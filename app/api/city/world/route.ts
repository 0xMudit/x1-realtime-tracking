import {NextRequest} from "next/server";
import {randomUUID} from "node:crypto";
import {isValidCell,getResolution,cellToLatLng} from "h3-js";
import {GET as geo} from "../../geo/[service]/route";
import {routeDemoFleet,type RoutedVehicle} from "@/components/demo-fleet";
import {packFleet,unpackFleet,type Layout,type SharedFrame} from "@/shared/city-room";
import {LivingCity,scenarios,type Scenario} from "@/shared/living-city";
import {readRecord,writeRecord} from "@/lib/journey-store";
import {occupancy} from "@/lib/inventory";
import {allowed} from "@/lib/dispatch";
import {recordFleet} from "@/lib/stream-bridge";

export const maxDuration=60;
type Network={id:string;expires:number;layoutId:string;layout:Layout};
type Room=SharedFrame & {id:string;expires:number};
const building=new Map<string,Promise<Network>>();
const cache=new Map<string,Network>();
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const provider:typeof fetch=async input=>{
  if(typeof input!=="string" || !input.startsWith("/api/geo/"))throw Error("Unexpected provider");
  return geo(new NextRequest("https://internal.invalid"+input));
};
async function build(id:string){
  const entry=await readRecord<Network>("road-layout-v1",id);
  if(entry && entry.value.expires>Date.now())return entry.value;
  const cars:RoutedVehicle[]=[];
  await routeDemoFleet(cellToLatLng(id),batch=>cars.push(...batch),()=>false,provider);
  if(cars.length!==100)throw Error("Incomplete routes");
  const layout=packFleet(cars);
  const network={id,layout,layoutId:randomUUID(),expires:Date.now()+12*3600000};
  if(await writeRecord("road-layout-v1",network,entry?.etag))return network;
  const winner=await readRecord<Network>("road-layout-v1",id);
  if(!winner)throw Error("Layout unavailable");
  return winner.value;
}
async function network(id:string){
  const local=cache.get(id);
  if(local && local.expires>Date.now())return local;
  if(!building.has(id))building.set(id,build(id).finally(()=>building.delete(id)));
  const result=await building.get(id)!;
  if(cache.size>=12)cache.delete(cache.keys().next().value!);
  cache.set(id,result);
  return result;
}
async function world(request:Request,mode?:Scenario){
  const params=new URL(request.url).searchParams;
  const id=params.get("cell")??"";
  if(!isValidCell(id)||getResolution(id)!==8)return reply({},400);
  if(!await allowed(request,mode?"book":"read"))return reply({},429);
  try{
    const {layout,layoutId}=await network(id);
    const fleet=unpackFleet(layout);
    const held=await occupancy(id);
    for(let i=0;i<4;i++){
      const record=await readRecord<Room>("city-world-v1",id);
      const now=Math.floor(Date.now()/1000)*1000;
      const old=record?.value;
      let room=old;
      // A dormant zone starts a fresh simulation instead of replaying hours
      // of unseen traffic. Continuously occupied rooms never wrap their clock.
      const fresh=!old || old.layoutId!==layoutId || now-old.at>1800000;
      if(!old || fresh || mode || now-old.at>=10000){
        const engine=fresh?new LivingCity(fleet,held):LivingCity.restore(fleet,old.state);
        engine.advance(fresh?145:Math.max(0,(now-old.at)/1000));
        engine.reconcile(held);
        if(mode && mode!==engine.mode)engine.change(mode);
        room={id,layoutId,at:now,expires:now+86400000,state:engine.checkpoint(fleet),version:(old?.version??0)+1};
        if(!await writeRecord("city-world-v1",room,record?.etag))continue;
        recordFleet(layoutId,engine.snapshot(),now);
      }
      return reply({...room,time:Date.now(),layout:params.get("layout")===layoutId?undefined:layout});
    }
    return reply({},409);
  }catch{return reply({error:"Shared city temporarily unavailable"},503);}
}
export async function GET(request:Request){return world(request);}
export async function POST(request:Request){
  if(request.headers.get("content-type")!=="application/json")return reply({},415);
  const mode=new URL(request.url).searchParams.get("scenario")??"";
  if(!Object.hasOwn(scenarios,mode))return reply({},400);
  return world(request,mode as Scenario);
}
