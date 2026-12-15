import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {EventEmitter} from "node:events";
import {setTimeout as wait} from "node:timers/promises";
import {execFileSync} from "node:child_process";
import {sql,redis,latest} from "./core.mjs";
import {startWorker} from "./worker.mjs";
import {gateway,sink} from "./gateway.mjs";

const slow=new EventEmitter(),delivered=[];
slow.write=text=>{delivered.push(Number(text.split("\n")[0].slice(4)));return false;};
const send=sink(slow);
for(let seq=1;seq<=10000;seq++)send({seq});
slow.emit("drain");
assert.deepEqual(delivered,[1,10000]);
console.log("PASS slow reader has one pending event");
let worker=await startWorker();
const a=await gateway(0),b=await gateway(0);
const cache=redis();await cache.connect();
const run=randomUUID();
const url=g=>"http://127.0.0.1:"+g.port;
const event=(seq,trip=run)=>({trip,vehicle:"CAB-01",seq,stage:"ride",at:Date.now(),lat:28.6+seq*.000001,lon:77.2});
async function publish(items){
  const r=await fetch(url(a)+"/events",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(items)});
  assert.equal(r.status,202);
}
const stop=new AbortController();
const subscribe=async g=>(await fetch(url(g)+"/stream/"+run,{signal:stop.signal})).body.pipeThrough(new TextDecoderStream()).getReader();
async function expectSeq(seq){
  for(let n=0;n<400;n++){
    const r=await fetch(url(b)+"/latest/"+run);
    if(r.ok && (await r.json()).seq===seq)return;
    await wait(150);
  }
  throw Error("Missing snapshot "+seq);
}
let offline=false;
const service=action=>execFileSync("docker",["compose",action,"redis"],{stdio:"inherit"});
try{
  const readers=await Promise.all([subscribe(a),subscribe(b)]);
  await publish([event(2),event(2),event(1)]);
  await expectSeq(2);
  for(const reader of readers){
    const result=await Promise.race([reader.read(),wait(5000).then(()=>({}))]);
    assert.match(result.value,/id: 2/);
  }
  assert.equal((await sql.query("select count(*)::int n from x1_events where trip=$1",[run])).rows[0].n,2);
  console.log("PASS cross-gateway fanout, duplicate suppression and stale fix fencing");
  await worker();worker=null;
  await publish([event(3)]);
  assert.equal((await latest(cache,run)).seq,2);
  worker=await startWorker();await expectSeq(3);
  console.log("PASS durable Kafka replay after worker restart");
  if(process.argv.includes("--outage")){
    offline=true;service("stop");
    assert.equal((await latest(cache,run)).seq,3);
    await publish([event(4)]);
    await wait(1200);
    service("start");offline=false;
    for(let i=0;i<150;i++){
      if(cache.isReady && await cache.hGet("x1:trip:"+run,"seq")==="4")break;
      await wait(200);
    }
    assert.equal(await cache.hGet("x1:trip:"+run,"seq"),"4");
    console.log("PASS Redis outage, SQL fallback and resumed projection");
  }
  const start=performance.now();
  for(let i=0;i<100;i++)await publish(Array.from({length:100},(_,j)=>event(i+1,run+"-"+j)));
  let n=0;
  for(let i=0;i<350 && n!==10000;i++){
    await wait(100);
    n=(await sql.query("SELECT count(*)::int n FROM x1_events WHERE trip LIKE $1",[run+"-%"])).rows[0].n;
  }
  assert.equal(n,10000);
  const seconds=(performance.now()-start)/1000;
  const count=await sql.query("SELECT count(*)::int n FROM x1_latest WHERE trip LIKE $1 AND seq=100",[run+"-%"]);
  assert.equal(count.rows[0].n,100);
  console.log("PASS 100 trips, 100 POST batches, 10000 durable events",seconds.toFixed(2),"s",Math.round(n/seconds),"events/s");
  console.log(await (await fetch(url(b)+"/metrics")).json());
}finally{
  if(offline)service("start");
  stop.abort();cache.destroy();
  await Promise.all([a.stop(),b.stop(),worker?.()]);
  await sql.end();
}
