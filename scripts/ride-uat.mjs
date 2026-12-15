import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const base = process.argv[2] || "http://localhost:3194";
const local = ["localhost","127.0.0.1"].includes(new URL(base).hostname);
const path = (a,b) => ({points:[a.point,b.point],duration:180,distance:1600});
const pickup = {point:[28.6328,77.2197],name:"Connaught Place"};
const destination = {point:[28.6271,77.2166],name:"Jantar Mantar"};
const stop = {point:[28.6302,77.2179],name:"Demo stop"};
const far = {point:[23.165,79.93],name:"Out of range"};
const candidates = [2,1].map(n=>{
  const position = [pickup.point[0]+.004*n,pickup.point[1]];
  return {id:"CAB-0"+n,position,approach:path({point:position},pickup)};
});
const plan = {pickup,destination,stops:[],manual:true,departure:0,kind:"cab",candidates,road:path(pickup,destination)};
// Keep the snapshot large enough to exercise compressed responses and weak ETags.
plan.road.points = Array.from({length:130},(_,i)=>pickup.point.map((p,j)=>p+(destination.point[j]-p)*i/129));
let checks=0;
async function post(body,token,status=200) {
  const res=await fetch(base+"/api/journeys",{method:"POST",headers:{"Content-Type":"application/json",...(token && {Authorization:"Bearer "+token})},body:JSON.stringify(body)});
  const data = await res.json();
  if(Array.isArray(status)){
    assert(status.includes(res.status),body.action+" unexpected "+res.status);
    checks++;
    return res.status;
  }
  assert.equal(res.status,status,body.action+" expected "+status+" got "+res.status+" "+(data.error||""));
  checks++;
  return data;
}
const create = (changes={},status=201)=>post({action:"create",plan:{...plan,...changes}},null,status);
const action = (trip,token,name,changes={},status=200) => post({id:trip.id,revision:trip.revision,candidate:trip.candidate.id,action:name,...changes},token,status);
const read = (t,key)=>action(t,key,"read");
const waitStage = async(t,key,ms) => {await sleep(ms);return read(t,key);};
await create({destination:far},400);
await create({stops:[far]},400);
await create({stops:[stop,stop,stop]},400);
await create({candidates:[{...candidates[0],position:far.point}]},400);
await create({departure:Date.now()+86400000},400);
console.log("PASS service radius, stops, supply and schedule validation");
let t=await create();
const {token,invites:{driver,viewer},pin,fare}=t;
assert.equal(t.candidate.id,"CAB-01");
assert.equal(t.factor,1.1);
assert.equal(fare,105);
await action(t,null,"read",{},403);
await action(t,"a".repeat(48),"read",{},403);
for(const key of [driver,viewer]){
  const safe=await read(t,key);
  for(const field of ["keys","pin","invites","pending","token","review"]) assert(!Object.hasOwn(safe,field));
}
await action(t,viewer,"accept",{},403);
await action(t,driver,"cancel",{},403);
await action(t,token,"checkout",{},409);
console.log("PASS credentials, role permissions, quote, early checkout");
const stale=t;
t=await action(t,driver,"decline");
assert.equal(t.candidate.id,"CAB-02");
await action(stale,driver,"accept",{},409);
t=await action(t,driver,"accept");
assert.equal((await read(t,viewer)).stage,"assigned");
t=await action(t,token,"checkin");
assert.equal((await read(t,viewer)).checkedIn,true);
t=await action(t,driver,"arrive");
t=await action(t,driver,"start",{pin:"0000"});
assert(t.warning && t.stage==="arrived");
t=await action(t,driver,"start",{pin});
assert.equal(t.stage,"ride");
await action(t,token,"reroute",{road:plan.road,destination:far},400);
t=await action(t,token,"reroute",{road:{...path(pickup,stop),distance:330,duration:36},destination:stop});
assert.equal(t.fare,fare);
assert.deepEqual(t.destination,stop);
console.log("PASS reassignment, stale action, shared state, check-in, PIN, reroute and fare lock");
const payment = waitStage(t,token,30500);
const delayed=await create({candidates:[{...candidates[0],id:"CAB-05"}],departure:t.serverTime+8000,stops:[stop],road:{...plan.road,points:[pickup.point,stop.point,destination.point]}});
assert.equal(delayed.stage,"scheduled");
const timed=local ? await create({candidates:candidates.map((c,i)=>({...c,id:"CAB-0"+(i===0?4:3)}))}) : null;
const exhausted=await create({candidates:[candidates[1]]});
assert.equal((await action(exhausted,exhausted.token,"decline")).stage,"unmatched");
const auto=await create({manual:false});
assert.equal(auto.stage,"assigned");
let lock=await action(auto,auto.token,"arrive");
for(let i=0;i<5;i++) lock=await action(lock,auto.token,"start",{pin:"0000"});
await action(lock,auto.token,"start",{pin:auto.pin},429);
assert.equal((await action(lock,auto.token,"cancel")).stage,"cancelled");
console.log("PASS exhausted supply, solo dispatch, PIN lockout, cancellation");
if(local){
  const times=[];
  const start=performance.now();
  await Promise.all(Array.from({length:8},async()=>{
    for(let i=0;i<25;i++){
      const begin=performance.now();
      assert.equal((await read(t,viewer)).id,t.id);
      times.push(performance.now()-begin);
    }
  }));
  times.sort((a,b)=>a-b);
  console.log("Local read benchmark · 8 clients, 200 reads",JSON.stringify({rps:Math.round(200000/(performance.now()-start)),p50:times[99].toFixed(1),p95:times[189].toFixed(1)}));
}
// Compare the deadline with the API clock. The runner can be ahead of it.
let due=await read(delayed,delayed.token);
try{
  if(due.stage==="scheduled" && due.serverTime<due.departure){
    await sleep(due.departure-due.serverTime+250);
    due=await read(delayed,delayed.token);
  }
  assert.equal(due.stage,"offered");
  assert.equal(due.since,delayed.departure);
  assert.equal(due.stops.length,1);
}finally{
  if(["scheduled","offered"].includes(due.stage))await action(due,delayed.token,"cancel");
}
t=await payment;
assert.equal(t.stage,"checkout");
const paid=await action(t,token,"checkout");
assert.equal(paid.stage,"complete");
assert.equal((await action(t,token,"checkout")).revision,paid.revision);
await action(paid,token,"rate",{rating:6,review:""},409);
t=await action(paid,token,"rate",{rating:4,review:"Sample review"});
assert.equal((await read(t,token)).review,"Sample review");
assert.equal((await read(t,viewer)).review,undefined);
console.log("PASS scheduling, stops, checkout replay, rating and private review");
const race=await create();
const writes=await Promise.all(["accept","decline"].map(name=>action(race,race.invites.driver,name,{},[200,409])));
assert.deepEqual(writes.sort(),[200,409]);
const winner=await read(race,race.token);
assert.equal(winner.revision,2);
await action(winner,race.token,"cancel");
console.log("PASS concurrent acceptance and rejection commit only one revision");
if(timed){
  await sleep(Math.max(0,timed.since+60500-Date.now()));
  const next=await read(timed,timed.token);
  assert.equal(next.candidate.id,"CAB-04");
  await action(next,timed.token,"cancel");
  await action(timed,timed.token,"accept",{},409);
  console.log("PASS offer expiry and stale acceptance");
}
console.log("PASS",checks,"HTTP checks");
