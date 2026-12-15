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
console.log("PASS simultaneous bookings, shared occupancy and release");
