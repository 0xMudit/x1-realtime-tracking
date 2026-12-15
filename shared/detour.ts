import {distanceKm,offset,pointAlong,roadLegs,joinRoads,type Point,type RoadPath} from "./geo-client";

// Test entire segments, including long stretches without intermediate vertices.
export function clears(road:RoadPath,block:Point,radius=.045){
  const cos=Math.cos(block[0]*Math.PI/180);
  return road.points.every((p,i)=>{
    if(!i)return distanceKm(p,block)>radius;
    const a=road.points[i-1];
    const x=(p[1]-a[1])*cos,y=p[0]-a[0];
    const f=Math.max(0,Math.min(1,((block[1]-a[1])*cos*x+(block[0]-a[0])*y)/(x*x+y*y||1)));
    return distanceKm([a[0]+y*f,a[1]+(p[1]-a[1])*f],block)>radius;
  });
}

export async function detour(road:RoadPath,fraction:number){
  const sample=(t:number)=>pointAlong(road.points,fraction+(1-fraction)*t);
  const start=sample(0),end=sample(1),block=sample(.45);
  if(Math.min(distanceKm(start,block),distanceKm(end,block))<.12)throw Error("Too close to the stop to simulate a closure.");
  const a=sample(.4),b=sample(.5);
  const bearing=Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0]);
  const options=await Promise.all([-1,1].map(async side=>{
    try {
      const via=offset(block,Math.min(.85,Math.max(.22,distanceKm(start,end)*.22)),bearing+side*Math.PI/2);
      return joinRoads(await roadLegs([start,via,end]));
    } catch {return null;}
  }));
  const path=options.filter((r):r is RoadPath=>!!r && r.points.length>=2 && clears(r,block))
    .sort((a,b)=>a.duration-b.duration)[0];
  if(!path)throw Error("No routed detour clears the closure. Keeping your current route.");
  return {road:path,block};
}
