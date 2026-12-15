import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {sql} from "./core.mjs";

const origin=new URL(process.env.X1_GATEWAY_URL);
assert.equal(origin.protocol,"https:");
assert(process.env.X1_GATEWAY_TOKEN && process.env.DATABASE_URL);
const trip="uat-"+randomUUID();
const event={trip,seq:2,at:Date.now(),lat:28.61,lon:77.21,vehicle:"CAB-01",stage:"ride"};
const auth={Authorization:"Bearer "+process.env.X1_GATEWAY_TOKEN.trim()};
const timeout=AbortSignal.timeout(90000);
const get=(path,headers=auth)=>fetch(new URL(path,origin),{headers,signal:timeout,redirect:"error"});
const post=events=>fetch(new URL("/events",origin),{method:"POST",signal:timeout,redirect:"error",
  headers:{...auth,"Content-Type":"application/json"},body:JSON.stringify(events)});
const stats=async()=>{const r=await get("/metrics");assert.equal(r.status,200);return r.json();};
try{
  assert.equal((await get("/healthz",{})).status,200);
  assert.equal((await get("/metrics",{})).status,401);
  const initial=await stats();
  assert(initial.redis);
  assert.equal((await get("/latest/"+trip)).status,404);
  assert.equal((await post([{...event,seq:-1}])).status,400);
  console.log("PASS health, bearer protection, input rejection and cache miss");
  const stream=await get("/stream/"+trip);
  assert.equal(stream.status,200);
  const reader=stream.body.pipeThrough(new TextDecoderStream()).getReader();
  try{
    assert.equal((await post([event])).status,202);
    let text="";
    while(!text.includes("\n\n")){
      const {value,done}=await reader.read();
      assert(!done);
      text+=value;
    }
    assert.deepEqual(JSON.parse(text.split("data: ")[1].split("\n")[0]),event);
    console.log("PASS Kafka to PostgreSQL, Redis Pub/Sub and authenticated SSE");
  }finally{await reader.cancel();}
  assert.equal((await post([event,{...event,seq:1}])).status,202);
  let rows=[];
  for(let i=0;i<25;i++){
    await delay(500);
    ({rows}=await sql.query("SELECT seq::int FROM x1_events WHERE trip=$1 ORDER BY seq",[trip]));
    if(rows.length===2)break;
  }
  assert.deepEqual(rows,[{seq:1},{seq:2}]);
  assert.deepEqual((await sql.query("SELECT data FROM x1_latest WHERE trip=$1",[trip])).rows[0].data,event);
  assert.deepEqual(await (await get("/latest/"+trip)).json(),event);
  const end=await stats();
  assert(end.hits>initial.hits && end.misses>initial.misses);
  console.log("PASS deduplication, late update, durable and cached latest, measured hits and misses",end);

  // Match an actual web checkpoint to its persisted fleet instead of relying
  // on a nonzero count, which could come from an unrelated demo visitor.
  if(process.argv[2]){
    const web=new URL(process.argv[2]);
    assert.equal(web.protocol,"https:");
    const {latLngToCell}=await import("h3-js");
    const city=latLngToCell(28.6721,77.192,8);
    const request=async path=>{
      const response=await fetch(new URL(path,web),{signal:AbortSignal.timeout(65000)});
      assert.equal(response.status,200);
      return response.json();
    };
    const room=await request("/api/city/world?cell="+city);
    assert.equal(room.layout.cars.length,100);
    let fixes=0;
    for(let i=0;i<20 && !fixes;i++){
      await delay(1000);
      const result=await sql.query("SELECT count(*)::int AS fixes FROM x1_events WHERE trip LIKE $1 AND seq=$2",
        [room.layoutId+"-%",room.at]);
      fixes=result.rows[0].fixes;
    }
    assert(fixes>0 && fixes<=100,"No matching fleet checkpoint in PostgreSQL");
    const health=await request("/api/city?metrics=1");
    assert(health.shared && health.pipeline?.redis && health.pipeline.events>=fixes);
    assert.equal((await request("/api/journeys")).scope,"shared");
    console.log("PASS hosted web checkpoint to SQL and shared Control Room",fixes,"vehicle fixes");
  }
}finally{await sql.end();}
