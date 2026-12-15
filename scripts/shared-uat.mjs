import assert from "node:assert/strict";
import {latLngToCell} from "h3-js";
const base=process.argv[2]||"http://localhost:3000";
const pickup={name:"Sample",point:[28.605,77.25]};
const destination={name:"Gate",point:[28.61,77.25]};
const position=[28.604,77.25];
const id="CAB-01",road={points:[pickup.point,destination.point],distance:555,duration:90};
const plan={pickup,destination,kind:"cab",departure:0,manual:false,requestedVehicle:id,stops:[],road,
  candidates:[{id,position,approach:{points:[position,pickup.point],distance:100,duration:30}}]};
const call=(body,token)=>fetch(base+"/api/journeys",{method:"POST",headers:{"Content-Type":"application/json",
  ...(token && {authorization:"Bearer "+token})},body:JSON.stringify(body)});
const occupied=async()=> (await (await fetch(base+"/api/city?cell="+latLngToCell(...pickup.point,8))).json()).held.includes(id);
const race=await Promise.all([call({action:"create",plan}),call({action:"create",plan})]);
const wins=race.filter(r=>r.status===201);
try{
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);
  assert(await occupied());
}finally{
  for(const response of wins){
    const t=await response.json();
    assert((await call({action:"cancel",id:t.id,candidate:id,revision:t.revision},t.token)).ok);
  }
}
assert(!await occupied());
const pooled=await (await call({action:"create",plan:{...plan,pooled:true,market:{pressure:2,rain:true},
  candidates:[{...plan.candidates[0],approach:{...plan.candidates[0].approach,duration:1}}],road:{...road,duration:2}}})).json();
assert.equal(pooled.pooled,true);
assert(pooled.pool.board>0 && pooled.pool.exit>pooled.pool.board && pooled.pool.exit<1);
assert(pooled.pool.walkMetres<=400);
assert(Math.abs(pooled.factor-1.08)<1e-8);
assert.equal(pooled.comparison.length,1);
async function update(t,action,extra={}){
  const r=await call({action,id:t.id,candidate:id,revision:t.revision,...extra},pooled.token);
  assert(r.ok,action+" "+r.status);
  return r.json();
}
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
await sleep(30100);
const started=await update(pooled,"start",{pin:pooled.pin});
await sleep(30100);
// No intervening read or checkout should be necessary to release inventory.
assert(!await occupied());
const lost=await update(started,"checkout",{scenario:"lost"});
assert(lost.receiptPending && !lost.payment);
const recovered=await update(lost,"reconcile");
const replay=await update(lost,"reconcile");
assert.equal(recovered.stage,"complete");
assert.equal(recovered.payment.reference,replay.payment.reference);
assert.equal(recovered.actualEnd,recovered.predictedEnd);
assert(!await occupied());
console.log("PASS pooled fare, ETA, missing acknowledgement and one recovered receipt");
console.log("PASS simultaneous bookings, shared occupancy and release");
