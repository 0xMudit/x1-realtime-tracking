import {anchor} from "@/shared/district";
import {cityArea, cityProfiles, nearIds, type CityArea} from "@/shared/city-fleet";
import {cityLimitKm, distanceKm, joinRoads, offset, roadPose, roadLegs, type Point, type RoadPath} from "@/shared/geo-client";

export type VehicleKind = "cab" | "auto" | "bus" | "bike";
export type FleetVehicle = {id:string; type:VehicleKind; driver:string; position:Point; speedKmh:number};
export type RoutedVehicle = FleetVehicle & {road:RoadPath; phase:number};
const near=nearIds.map(id=>cityProfiles.find(v=>v.id===id)!);
const outer=cityProfiles.filter(v=>!nearIds.includes(v.id));

// One directed road circuit supplies many drivers, including the return leg.
// Choose anchors on nested ellipses around the city, with alternating directions.
async function circuit(origin:Point, area:CityArea, scale:number, turn:number, limit:number,request:typeof fetch) {
  const corners=limit===2?5:9;
  const points=Array.from({length:corners},(_,i)=>{
    const angle=(turn%2?-1:1)*i*Math.PI*2/corners+turn*.41;
    const x=area.east*Math.sin(angle)*scale, y=area.north*Math.cos(angle)*scale;
    return offset(area.center,Math.hypot(x,y),Math.atan2(x,y));
  });
  const road=joinRoads(await roadLegs([...points,points[0]],request));
  if(road.distance<350 || road.points.length<5 || distanceKm(road.points[0],road.points.at(-1)!)>.025 ||
    road.points.some(p=>distanceKm(origin,p)>limit)) throw Error("Circuit out of bounds");
  return road;
}
function place(group:typeof cityProfiles,road:RoadPath,shift:number):RoutedVehicle[] {
  return group.map((p,i)=>({
    id:p.id,type:p.type as VehicleKind,driver:p.driver,speedKmh:p.nominalSpeedKmh,
    road,phase:(i+shift)/group.length,position:road.points[0],
  }));
}
export async function routeDemoFleet(center:Point,onBatch:(vehicles:RoutedVehicle[])=>void,cancelled:()=>boolean,request:typeof fetch=fetch) {
  center=anchor(center);
  const area=cityArea(center,request);
  const local={center,east:1,north:1,name:"Pickup"};
  let close:RoadPath|undefined;
  for(const [i,scale] of [.94,.58,.31].entries()){
    if(cancelled()) return;
    try {close=await circuit(center,local,scale,i,2,request);break;} catch { /* Retry tighter around pickup. */ }
  }
  if(close && !cancelled()) onBatch(place(near,close,.26));
  const city=await area;
  const roads:RoadPath[]=[];
  let next=0;
  const missing:number[]=[];
  const scales=[.23,.43,.64,.84,1,.33,.74];
  function assign(i:number,road:RoadPath) {
    const drivers=outer.filter((_,index)=>index%scales.length===i);
    if(!cancelled()) onBatch(place(drivers,road,(i*.618+.35)%1));
  }
  async function worker() {
    while(!cancelled() && next<scales.length) {
      const i=next++;
      try {
        const road=await circuit(center,city,scales[i],i,cityLimitKm,request);
        roads[i]=road;
        assign(i,road);
      } catch {missing.push(i);}
    }
  }
  await Promise.all([worker(),worker()]);
  // Reuse another valid circuit with shifted starting distances when a ring
  // crosses water or a routing provider times out. Never invent a straight leg.
  const valid=roads.filter(Boolean);
  if(valid.length) {
    missing.sort((a,b)=>a-b).forEach((i,j)=>assign(i,valid[j%valid.length]));
    if(!close && !cancelled()) onBatch(place(near,valid[0],.85));
  }
}

export function movingFleet(vehicles:RoutedVehicle[], seconds:number) {
  return vehicles.map(({road,id,type,driver,speedKmh,phase})=>{
    const duration=Math.max(30,road.distance/(speedKmh/3.6));
    return {id,type,driver,speedKmh,...roadPose(road.points,(seconds/duration+phase)%1)};
  });
}
