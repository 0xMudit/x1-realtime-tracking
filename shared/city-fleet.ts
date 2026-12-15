import profiles from "../components/fleet-profiles.json";
import {distanceKm, type Point} from "./geo-client";

const first=["Aditi","Vihaan","Aman","Riya","Ishaan","Tara","Arnav","Nisha","Zoya","Rohan"];
const last=["Verma","Khan","Joshi","Iyer","Singh","Das","Kapoor"];
const additions=Array.from({length:70},(_,i)=>{
  const [type,n,speed]=i<30?["cab",i+6,40] as const:i<45?["auto",i-24,26] as const:
    i<50?["bus",i-39,30] as const:["bike",i-34,36] as const;
  return {id:type.toUpperCase()+"-"+String(n).padStart(2,"0"),type,nominalSpeedKmh:speed,
    driver:first[i%10]+" "+last[Math.floor(i/10)]};
});
export const cityProfiles=[...profiles,...additions];
export const nearIds=["CAB-01","AUTO-01","BIKE-01","CAB-02","BUS-01","BIKE-02","CAB-03","AUTO-02"];
// The demo uses a stable assignment per synthetic driver, shared by the map and API.
const bookable=new Set(cityProfiles.filter((p,i)=>nearIds.includes(p.id) || i%3!==0).map(p=>p.id));
export const canRequest=(id:string)=>bookable.has(id);

export type CityArea={center:Point; east:number; north:number; name:string};
export async function cityArea(pickup:Point,request:typeof fetch=fetch):Promise<CityArea> {
  const fallback={center:pickup,east:28,north:28,name:"City"};
  try {
    const res=await request("/api/geo/city?lat="+pickup[0].toFixed(2)+"&lon="+pickup[1].toFixed(2),
      {signal:AbortSignal.timeout(4500)});
    if(!res.ok) return fallback;
    const feature=(await res.json()).features?.[0];
    const extent=feature?.properties?.extent;
    if(!Array.isArray(extent) || extent.length!==4 || !extent.every(Number.isFinite)) return fallback;
    const [west,top,east,bottom]=extent;
    const center:Point=[(bottom+top)/2,(west+east)/2];
    const width=distanceKm(center,[center[0],east]);
    const height=distanceKm(center,[top,center[1]]);
    if(distanceKm(center,pickup)>Math.min(50,Math.hypot(width,height)+5)) return fallback;
    return {center,east:Math.min(48,Math.max(8,width*1.16)),north:Math.min(48,Math.max(8,height*1.16)),
      name:feature.properties.name || "City"};
  } catch {return fallback;}
}
