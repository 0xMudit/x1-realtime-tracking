import assert from "node:assert/strict";
import { distanceKm, joinRoads, roadLegs, roadPose } from "../shared/geo-client.ts";
const base=process.argv[2]||"http://localhost:3194";
const fetchFrom=globalThis.fetch;
globalThis.fetch=(p,options)=>fetchFrom(new URL(p,base),options);
const square=[[0,0],[.001,0],[.001,.001],[0,.001],[0,0]];
for (const [i,angle] of [0,90,180,270].entries()) {
  const pose=roadPose(square,(i+.5)/4);
  assert(Math.abs(pose.heading-angle)<.01);
}
for(const [name,a,b] of [
  ["Delhi",[28.6328,77.2197],[28.6271,77.2166]],
  ["Jabalpur",[23.165,79.93],[23.168,79.95]],
]){
  const legs=await roadLegs([a,b,a]);
  assert.equal(legs.length,2);
  const road=joinRoads(legs);
  assert(road.points.length>10);
  assert(distanceKm(road.points[0],road.points.at(-1))<.003);
  let length=0,prev=roadPose(road.points,0),turns=0;
  for(let i=1;i<=2000;i++){
    const pose=roadPose(road.points,i/2000);
    const step=distanceKm(prev.position,pose.position)*1000;
    assert(Number.isFinite(pose.heading) && step<road.distance/2000*1.1);
    length+=step;
    const delta=Math.abs((pose.heading-prev.heading+540)%360-180);
    if(delta>10)turns++;
    prev=pose;
  }
  assert(length>road.distance*.95 && length<road.distance*1.05 && turns>2);
  console.log("PASS",name,"round trip",road.points.length,"vertices",Math.round(length),"m",turns,"heading changes");
}
