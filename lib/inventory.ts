import {readRecord,writeRecord} from "./journey-store";
import {district} from "@/shared/district";
import type {Journey} from "@/shared/journey";

type Hold={trip:string;expires:number};
type Board={id:string;expires:number;holds:Record<string,Hold>};
const bucket="city-inventory";
export async function occupancy(id:string){
  const board=await readRecord<Board>(bucket,id);
  return Object.entries(board?.value.holds??{}).filter(([,v])=>v.expires>Date.now()).map(([driver])=>driver);
}

// A single conditional write claims the winner and any outstanding manual offers.
// Never release a vehicle on behalf of an older trip that no longer owns it.
export async function reserve(ride:Journey,ids:string[]){
  const id=district(ride.pickup.point);
  for(let n=0;n<6;n++){
    const snapshot=await readRecord<Board>(bucket,id);
    const holds=snapshot?.value.holds??{};
    const now=Date.now();
    for(const [key,h] of Object.entries(holds)){
      if(h.expires<=now || h.trip===ride.id) delete holds[key];
    }
    if(ids.some(key=>holds[key])) return false;
    for(const key of ids) holds[key]={trip:ride.id,expires:ride.expires};
    if(await writeRecord(bucket,{id,holds,expires:now+86400000},snapshot?.etag)) return true;
  }
  return false;
}

export async function releaseOthers(ride:Journey & {pending:{id:string}[]}){
  const keep=["complete","checkout","cancelled","unmatched"].includes(ride.stage)?[]:
    [ride.candidate.id,...(ride.stage==="offered"?ride.pending.map(c=>c.id):[])];
  const id=district(ride.pickup.point);
  for(let n=0;n<5;n++){
    const row=await readRecord<Board>(bucket,id);
    if(!row)return;
    const removed=Object.entries(row.value.holds).filter(([key,h])=>h.trip===ride.id && !keep.includes(key));
    // A rider can close the tab before checkout. Once the PIN has been
    // accepted, the ride deadline is fixed even when the route changes.
    const hold=row.value.holds[ride.candidate.id];
    const deadline=ride.stage==="ride"?ride.predictedEnd:undefined;
    const shorten=hold?.trip===ride.id && deadline!==undefined && hold.expires>deadline;
    if(!removed.length && !shorten)return;
    if(shorten)hold.expires=deadline;
    for(const [key] of removed)delete row.value.holds[key];
    if(await writeRecord(bucket,row.value,row.etag))return;
  }
  throw Error("Inventory busy");
}
