import {Kafka,logLevel} from "kafkajs";
import {createClient} from "redis";
import pg from "pg";

const database=process.env.DATABASE_URL?.replace("sslmode=require","sslmode=verify-full");
export const sql=new pg.Pool({connectionString:database||"postgres://x1:x1-local@127.0.0.1:15432/x1",
  max:4,idleTimeoutMillis:15000,connectionTimeoutMillis:12000});
sql.on("error",e=>console.warn("database connection closed",e.code));
export const redis=()=>createClient({url:process.env.REDIS_URL||"redis://127.0.0.1:16379",disableOfflineQueue:true})
  .on("error",err=>console.warn("redis",err.code));
const pem=value=>value?.replaceAll("\\n","\n");
const tls=process.env.KAFKA_TLS==="true"?{
  ca:pem(process.env.KAFKA_CA),cert:pem(process.env.KAFKA_CERT),key:pem(process.env.KAFKA_KEY),
  rejectUnauthorized:true}:false;
const sasl=process.env.KAFKA_USERNAME?{mechanism:"plain",username:process.env.KAFKA_USERNAME,password:process.env.KAFKA_PASSWORD}:undefined;
if(sasl && !tls)throw Error("Kafka credentials require TLS");
export const kafka=new Kafka({ssl:tls,sasl,connectionTimeout:10000,clientId:"x1",brokers:(process.env.KAFKA_BROKERS||"127.0.0.1:19092").split(","),
  logLevel:logLevel.ERROR,retry:{retries:5}});
export const topic=process.env.KAFKA_TOPIC||"x1.location.v1";
export const group="x1-projector-v1";
export const channel="x1:fix";
export const validId=id=>typeof id==="string" && /^[a-zA-Z0-9-]{1,64}$/.test(id);
export const valid=e=>e && validId(e.trip) && validId(e.vehicle) &&
  Number.isSafeInteger(e.seq) && e.seq>0 && Number.isSafeInteger(e.at) && e.at>0 && e.at<=Date.now()+10000 &&
  ["free","held","offline","boarding","payment","pickup","retry","assigned","arrived","ride","checkout","complete","cancelled","offered","scheduled","unmatched"].includes(e.stage) &&
  Number.isFinite(e.lat) && Math.abs(e.lat)<=90 && Number.isFinite(e.lon) && Math.abs(e.lon)<=180;
export async function setup(){
  await sql.query(`CREATE TABLE IF NOT EXISTS x1_events(
    trip text NOT NULL, seq bigint NOT NULL, data jsonb NOT NULL, received timestamptz DEFAULT clock_timestamp(),
    PRIMARY KEY(trip,seq));
    CREATE TABLE IF NOT EXISTS x1_latest(trip text PRIMARY KEY, seq bigint NOT NULL, data jsonb NOT NULL);
    CREATE INDEX IF NOT EXISTS x1_time ON x1_events(received)`);
  const admin=kafka.admin();
  await admin.connect();
  try{
    if(!(await admin.listTopics()).includes(topic)){
      if(process.env.KAFKA_MANAGED==="true")throw Error("Create the configured Kafka topic in the provider console first");
      await admin.createTopics({topics:[{topic,numPartitions:6,replicationFactor:1}],waitForLeaders:true});
    }
  }
  finally{await admin.disconnect();}
}
export function messages(events){
  return {topic,acks:-1,messages:events.map(e=>({key:e.trip,value:JSON.stringify(e)}))};
}

// Keep the highest trip sequence and publish it atomically. Replays can
// restore missing cache entries after a worker crash following SQL commit.
const apply=`
  local old=redis.call('HGET',KEYS[1],'seq')
  if old and tonumber(old)>=tonumber(ARGV[1]) then return 0 end
  redis.call('HSET',KEYS[1],'seq',ARGV[1],'data',ARGV[2])
  redis.call('EXPIRE',KEYS[1],86400)
  redis.call('PUBLISH',ARGV[3],ARGV[2])
  return 1`;
export async function project(cache,events){
  const batch=events.filter(valid);
  if(!batch.length)return;
  // One statement persists history and advances the durable high-water marks.
  const result=await sql.query(`WITH input AS (
    SELECT e->>'trip' AS trip,(e->>'seq')::bigint AS seq,e AS data FROM jsonb_array_elements($1) e
  ), saved AS (INSERT INTO x1_events(trip,seq,data)
    SELECT * FROM input ON CONFLICT DO NOTHING RETURNING trip)
  INSERT INTO x1_latest(trip,seq,data)
    SELECT DISTINCT ON(trip) * FROM input ORDER BY trip,seq DESC
    ON CONFLICT(trip) DO UPDATE SET seq=excluded.seq,data=excluded.data
      WHERE x1_latest.seq<excluded.seq RETURNING data`,[JSON.stringify(batch)]);
  const latest=new Map(result.rows.map(r=>[r.data.trip,r.data]));
  const recover=[...new Set(batch.map(e=>e.trip))].filter(id=>!latest.has(id));
  if(recover.length){
    const known=await sql.query("SELECT data FROM x1_latest WHERE trip=ANY($1::text[])",[recover]);
    for(const row of known.rows)latest.set(row.data.trip,row.data);
  }
  const replies=await Promise.all([...latest.values()].map(e=>cache.eval(apply,{
    keys:["x1:trip:"+e.trip],arguments:[String(e.seq),JSON.stringify(e),channel]})));
  return replies.reduce((a,b)=>a+b,0);
}
export async function latest(cache,trip){
  if(cache.isReady){
    try{
      const value=await cache.hGet("x1:trip:"+trip,"data");
      if(value){await cache.incr("x1:hit");return JSON.parse(value);}
      await cache.incr("x1:miss");
    }catch{/* A Redis reconnect should not make durable snapshots unavailable. */}
  }
  return (await sql.query("SELECT data FROM x1_latest WHERE trip=$1",[trip])).rows[0]?.data;
}
export async function metrics(cache){
  const {rows:[r]}=await sql.query(`SELECT count(*)::int AS events, count(distinct trip)::int AS trips,
    round(extract(epoch from clock_timestamp())*1000-max((data->>'at')::bigint))::bigint AS age,
    round(percentile_cont(0.95) within group(order by extract(epoch from received)*1000-(data->>'at')::bigint))::bigint AS lag
    FROM x1_events WHERE data->>'location' IS DISTINCT FROM 'false' AND received>now()-interval '60 seconds'`);
  const [hits,misses]=cache.isReady?await cache.mGet(["x1:hit","x1:miss"]):[null,null];
  return {events:r.events,trips:r.trips,age:r.age===null?null:Number(r.age),lag:r.lag===null?null:Number(r.lag),
    redis:cache.isReady,hits:Number(hits),misses:Number(misses)};
}
