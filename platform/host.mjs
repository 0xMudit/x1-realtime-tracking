import {sql} from "./core.mjs";
import {startWorker} from "./worker.mjs";
import {gateway} from "./gateway.mjs";

for(const key of ["KAFKA_BROKERS","DATABASE_URL","REDIS_URL","X1_GATEWAY_TOKEN"]){
  if(!process.env[key])throw Error("Missing "+key);
}
if(process.env.KAFKA_TLS!=="true" || !process.env.REDIS_URL.startsWith("rediss:"))throw Error("TLS required");
const worker=await startWorker();
const api=await gateway(Number(process.env.PORT||10000),"0.0.0.0");
console.log("X1 gateway and consumer ready");
async function cleanup(){
  await sql.query("DELETE FROM x1_events WHERE received<now()-interval '6 hours'");
  await sql.query("DELETE FROM x1_latest WHERE (data->>'at')::bigint<$1",[Date.now()-86400000]);
}
const timer=setInterval(()=>cleanup().catch(()=>console.warn("Retention cleanup delayed")),900000);
async function close(){
  clearInterval(timer);
  await api.stop();
  await worker();
  await sql.end();
}
process.once("SIGTERM",close);
process.once("SIGINT",close);
