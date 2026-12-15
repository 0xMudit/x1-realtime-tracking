import {after} from "next/server";
import type {Journey} from "@/shared/journey";
import {actorPose,type Frame} from "@/shared/living-city";

const gateway=process.env.X1_GATEWAY_URL?.trim().replace(/\/$/,"");
const headers={"Content-Type":"application/json",...(process.env.X1_GATEWAY_TOKEN?
  {Authorization:"Bearer "+process.env.X1_GATEWAY_TOKEN.trim()}:{})};
function publish(events:unknown[]){
  after(async()=>{
    try{
      const response=await fetch(gateway+"/events",{method:"POST",headers,body:JSON.stringify(events),signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw Error();
    }catch{console.warn("X1 telemetry export missed a batch");}
  });
}
export function recordJourney(t:Journey){
  if(!gateway)return;
  // Export only the lifecycle and synthetic ID. Never send visitor coordinates.
  publish([{trip:t.id,vehicle:t.candidate.id,seq:t.revision,stage:t.stage,at:Date.now(),lat:0,lon:0,location:false}]);
}
export function recordFleet(layoutId:string,frame:Frame,at:number){
  if(!gateway)return;
  publish(frame.actors.filter(a=>!a.stale).map(a=>{
    const [lat,lon]=actorPose(a).position;
    return {trip:layoutId+"-"+a.car.id,vehicle:a.car.id,seq:at,stage:a.phase,at,lat,lon};
  }));
}
export async function streamMetrics(){
  if(!gateway)return null;
  try{
    const response=await fetch(gateway+"/metrics",{headers,cache:"no-store",signal:AbortSignal.timeout(2000)});
    return response.ok?await response.json():null;
  }catch{return null;}
}
