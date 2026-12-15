// node scripts/realtime-uat.mjs https://x1-kashmir.vercel.app
import assert from "node:assert/strict";
import {setTimeout as wait} from "node:timers/promises";

const base=process.argv[2] || "http://localhost:3000";
async function call(body,token) {
  const r=await fetch(base+"/api/journeys",{method:"POST",headers:{
    "Content-Type":"application/json",...(token && {authorization:"Bearer "+token})},
    body:JSON.stringify(body)});
  assert(r.ok,body.action+" failed "+r.status);
  return r.json();
}

async function checkBooking(kind,index) {
  const lon=77.3197+index*.02;
  const pickup={point:[28.6328,lon],name:"Test pickup"};
  const destination={point:[28.5302,lon],name:"Test stop"};
  const position=[28.635,lon];
  const approach={points:[position,pickup.point],duration:8,distance:260};
  const road={points:[pickup.point,destination.point],duration:1800,distance:15350};
  const plan={pickup,destination,road,stops:[],departure:0,manual:false,kind,
    candidates:[{id:kind.toUpperCase()+"-01",position,approach}]};
  const t=await call({action:"create",plan});
  assert.equal(t.kind,kind);
  const act=(ride,action,extra={})=>call({id:t.id,candidate:t.candidate.id,revision:ride.revision,action,...extra},t.token);
  async function checkLeg(ride,phase,next){
    assert.equal(ride.stage,phase);
    const elapsed=ride.serverTime-ride.since;
    const start=performance.now()-elapsed;
    await wait(Math.max(0,15000-elapsed));
    const midway=await act(ride,"read");
    assert.equal(midway.stage,phase);
    await wait(Math.max(0,30500-(performance.now()-start)));
    const end=await act(ride,"read");
    assert.equal(end.stage,next);
    assert.equal(end.since-ride.since,30000);
    console.log("PASS",kind,phase,"leg still active after 15s, transitioned after",end.since-ride.since,"ms");
    return end;
  }
  const arrived=await checkLeg(t,"assigned","arrived");
  const riding=await act(arrived,"start",{pin:t.pin});
  const checkout=await checkLeg(riding,"ride","checkout");
  const paid=await act(checkout,"checkout");
  assert.equal(paid.stage,"complete");
  assert.equal((await act(paid,"rate",{rating:5,review:"Clock test"})).rating,5);
  console.log("PASS",kind,"guest pickup, ride, sandbox payment and rating");
}

await Promise.all(["cab","auto","bike","bus"].map(checkBooking));
