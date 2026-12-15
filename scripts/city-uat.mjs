// node scripts/city-uat.mjs http://localhost:3000
import assert from "node:assert/strict";
const base=process.argv[2] || "http://localhost:3000";
const km=([a,b],[x,y])=>{
  const r=Math.PI/180;
  return 12742*Math.asin(Math.sqrt(Math.sin((a-x)*r/2)**2+Math.cos(a*r)*Math.cos(x*r)*Math.sin((b-y)*r/2)**2));
};
for(const point of [[23.1709,79.931],[12.969,77.592]]) {
  const res=await fetch(base+"/api/rush?seed=21&pool=1&balance=1&lat="+point[0]+"&lon="+point[1]);
  assert.equal(res.status,200);
  const {run}=await res.json();
  assert.equal(run.network.nodes.length,20);
  assert.equal(run.network.links.length,62);
  assert.deepEqual(run.center,point.map(x=>+x.toFixed(2)));
  for(const link of run.network.links) {
    assert.deepEqual(link.points[0],run.network.nodes[link.a].point);
    assert.deepEqual(link.points.at(-1),run.network.nodes[link.b].point);
    assert(link.points.every(p=>km(p,point)<=20));
  }
  assert.equal(run.samples.at(-1).done,300);
  console.log("PASS local network, 20 km limit and completed rides",run.center);
}
assert.equal((await fetch(base+"/api/rush?lat=91&lon=0")).status,400);
const pickup={point:[28.6328,77.2197],name:"Connaught Place"};
const destination={point:[28.4595,77.0266],name:"Gurugram"};
assert(km(pickup.point,destination.point)>20);
const position=[28.703,77.211];
const road={points:[pickup.point,destination.point],distance:31000,duration:3400};
const approach={points:[position,pickup.point],distance:9800,duration:950};
const plan={pickup,destination,road,stops:[],departure:0,kind:"cab",manual:false};
async function request(id,requestedVehicle,status) {
  const r=await fetch(base+"/api/journeys",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"create",plan:{...plan,requestedVehicle,candidates:[{id,position,approach}]}})});
  assert.equal(r.status,status);
  return r.json();
}
await request("CAB-07",undefined,400);
await request("CAB-07","CAB-08",400);
await request("CAB-06","CAB-06",400);
const t=await request("CAB-07","CAB-07",201);
assert.equal(t.candidate.id,"CAB-07");
assert.equal(t.requestedVehicle,"CAB-07");
assert.equal(t.stage,"assigned");
assert.equal(t.fare,Math.round((67+18*31)*1.15/5)*5);
const cancel=await fetch(base+"/api/journeys",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+t.token},
  body:JSON.stringify({action:"cancel",id:t.id,revision:t.revision,candidate:t.candidate.id})});
assert.equal(cancel.status,200);
console.log("PASS citywide ride, exact driver, fare, unavailable driver rejection and cancellation");
