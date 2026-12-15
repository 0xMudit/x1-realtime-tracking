import {distanceKm, legPath, offset, type Point} from "@/shared/geo-client";
import type {Network} from "@/shared/rush";

// Walk both directions of each grid street exactly once in one OSRM request.
// Indexes have the same layout as the 4 x 5 Delhi model.
function buildTour(){
  const adjacent=Array.from({length:20},()=>[] as number[]);
  for(let i=0;i<20;i++) for(const j of [i+1,i+5]) {
    if(j>=20 || (j===i+1 && i%5===4)) continue;
    adjacent[i].push(j);
    adjacent[j].push(i);
  }
  const stack=[0],tour:number[]=[];
  while(stack.length) {
    const choices=adjacent[stack.at(-1)!];
    if(choices.length) stack.push(choices.pop()!);
    else tour.push(stack.pop()!);
  }
  return tour;
}
const tour=buildTour();
const hubLabel=(n:number)=>["North","North central","South central","South"][Math.floor(n/5)]+" · "+(n%5+1);

async function build(center:Point,scale:number):Promise<Network>{
  const targets=Array.from({length:20},(_,i)=>{
    const east=[-10,-3,0,3,10][i%5], north=[8,1.5,-1.5,-8][Math.floor(i/5)];
    const [lat,lon]=offset(center,Math.hypot(east,north)*scale,Math.atan2(east,north));
    return lon.toFixed(5)+","+lat.toFixed(5);
  });
  const base=(process.env.X1_OSRM_URL || "https://router.project-osrm.org").replace(/\/$/,"");
  const response=await fetch(base+"/route/v1/driving/"+tour.map(i=>targets[i]).join(";")+
    "?overview=false&steps=true&geometries=geojson&continue_straight=false",
    {signal:AbortSignal.timeout(12500),cache:"no-store"});
  if(!response.ok) throw Error("Road service unavailable");
  const data=await response.json();
  const legs=data.routes?.[0]?.legs;
  if(!legs || legs.length!==tour.length-1) throw Error("No road coverage");
  const nodes:Network["nodes"]=[],links:Network["links"]=[];
  const names=new Set<string>();
  for(let i=0;i<legs.length;i++) {
    const a=tour[i],b=tour[i+1];
    const {points,duration,distance}=legPath(legs[i]);
    // Centre is rounded to 0.01 degrees. Leave a kilometre of margin.
    if(points.length<2 || !duration || duration>3600 || distance<35 || points.some(p=>distanceKm(p,center)>19))
      throw Error("Route leaves local area");
    for(const [node,index] of [[a,0],[b,points.length-1]]) {
      const pos=points[index];
      if(!nodes[node]) {
        const street=data.waypoints[i+(node===a?0:1)]?.name?.trim();
        const name=street && !names.has(street)?street.slice(0,50):hubLabel(node);
        nodes[node]={name,point:pos};
        names.add(name);
      }
      if(distanceKm(pos,nodes[node].point)>.03) throw Error("Inconsistent road snap");
      points[index]=nodes[node].point;
    }
    links.push({a,b,points,km:distance/1000,seconds:duration});
  }
  return {nodes,links};
}

const cache=new Map<string,Promise<Network>>();
export function localNetwork(center:Point) {
  const key=center.join(",");
  const cached=cache.get(key);
  if(cached) return cached;
  const plan=(async()=>{
    for(const scale of [1,.53,.24]) {
      try {return await build(center,scale);}
      catch(error) {
        if(error instanceof Error && (error.name==="TimeoutError" || error.message==="Road service unavailable")) throw error;
      }
    }
    throw Error("Insufficient road coverage");
  })();
  if(cache.size>=8) cache.delete(cache.keys().next().value!);
  cache.set(key,plan);
  void plan.catch(()=>{if(cache.get(key)===plan) cache.delete(key);});
  return plan;
}
