import type {RoutedVehicle, VehicleKind} from "../components/demo-fleet";
import {canRequest, nearIds} from "./city-fleet";
import {distanceKm, pointAlong, roadPose, type Point, type RoadPath} from "./geo-client";
import {quote} from "./journey";

export const scenarios={
  auto:"Automatic", commute:"Morning commute", rain:"Heavy rain", station:"Station rush",
  concert:"Concert ends", airport:"Airport trips", traffic:"Gridlock", outage:"Drivers offline",
  gps:"GPS outage", decline:"Payment failures", cancel:"Driver cancellations",
} as const;
export type Scenario=keyof typeof scenarios;
export type Policy="eta"|"nearest";
export type Phase="free"|"pickup"|"boarding"|"ride"|"payment"|"retry"|"offline"|"held";
export const status:Record<Phase,string>={
  free:"Available",pickup:"To pickup",boarding:"Boarding",ride:"On trip",payment:"At drop-off",
  retry:"Retrying payment",offline:"Offline",held:"Reserved",
};
const cycle:Scenario[]=["commute","station","rain","traffic","concert","airport","gps","decline","outage","cancel"];
const reserve=new Set(["CAB-01","CAB-02","BIKE-01","BUS-01","AUTO-01"]);
const mod=(x:number,n:number)=>((x%n)+n)%n;
const at=(road:RoadPath,meters:number)=>pointAlong(road.points,mod(meters,road.distance)/road.distance);
export const riderName=(id:number)=>["Anika","Ravi","Sara","Dev","Kabir","Meera","Arjun","Anya","Neha","Ishaan"][id%10]+" #"+(id+1);

type EventKind="request"|"match"|"pickup"|"drop"|"payment"|"cancel"|"system"|"rating"|"guest";
export type CityEvent={seq:number;at:number;kind:EventKind;text:string;vehicle?:string;rider?:number};
type Order={
  road:RoadPath;kind:VehicleKind;pickup:number;point:Point;length:number;since:number;
  riders:number[];fare:number;patience:number;rejected?:string;retryAfter:number;
};
type Driver={
  car:RoutedVehicle;metres:number;phase:Phase;left:number;until:number;
  job?:Order;lostUntil:number;lastFix:number;
};
export type Actor={
  car:RoutedVehicle;metres:number;phase:Phase;mps:number;left:number;riders:number[];
  fare:number;stale:boolean;pickup?:Point;destination?:Point;since?:number;
};
export type Frame={
  time:number;actors:Actor[];events:CityEvent[];scenario:Scenario;policy:Policy;
  waiting:{point:Point;id:number;count:number;vehicle?:string}[];onboard:number;completed:number;earned:number;
  cancelled:number;requests:number;retries:number;secondsSaved:number;matches:number;
  attempts:number;waitSeconds:number;boarded:number;declined:number;
};
export function actorPose(actor:Actor,elapsed=0) {
  const {car,metres,left,mps}=actor;
  const travel=Math.min(left,mps*elapsed);
  return {id:car.id,type:car.type,speedKmh:car.speedKmh,driver:car.driver,
    ...roadPose(car.road.points,mod(metres+travel,car.road.distance)/car.road.distance)};
}

// Distances are measured along each directed OSRM loop. Only drivers on the
// same loop compete for a request, so a match never needs a connector line.
export class LivingCity {
  private drivers:Driver[];
  private queue:Order[]=[];
  private next=Array.from({length:100},(_,i)=>i%5*18+Math.floor(i/5)*3);
  private events:CityEvent[]=[];
  private serial=0;
  private seed=9182;
  time=0;
  private selected:Scenario="auto";
  policy:Policy="eta";
  private totals={completed:0,earned:0,cancelled:0,requests:0,retries:0,secondsSaved:0,
    matches:0,attempts:0,waitSeconds:0,boarded:0,declined:0};
  constructor(fleet:RoutedVehicle[],held:string[]=[]) {
    this.drivers=[...fleet].sort((a,b)=>a.id.localeCompare(b.id)).map(car=>({
      car,metres:car.phase*car.road.distance,phase:held.includes(car.id)?"held":"free",
      left:Infinity,until:0,lostUntil:0,lastFix:0,
    }));
  }
  get scenario() {return this.selected==="auto"?cycle[Math.floor(this.time/180)%cycle.length]:this.selected;}
  private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
  private pick<T>(a:T[]){return a[Math.floor(this.random()*a.length)];}
  private log(kind:EventKind,text:string,vehicle?:string,rider?:number){
    this.events.unshift({seq:++this.serial,at:this.time,kind,text,vehicle,rider});
    if(this.events.length>64) this.events.pop();
  }
  guest(text:string,id:string){this.log("guest",text,id);}
  private free(d:Driver){d.phase="free";d.job=undefined;d.left=Infinity;d.until=0;}
  // Check the entire shortlist before taking any driver. A held vehicle is
  // excluded from matching, offline events and subsequent competing claims.
  claim(ids:string[]) {
    const drivers=ids.map(id=>this.drivers.find(d=>d.car.id===id));
    if(!ids.length || new Set(ids).size!==ids.length ||
      drivers.some(d=>!d || d.phase!=="free" || d.lostUntil>this.time || !canRequest(d.car.id))) return false;
    for(const d of drivers) d!.phase="held";
    return true;
  }
  reconcile(ids:string[]){
    for(const d of this.drivers) {
      if(!ids.includes(d.car.id)) {
        if(d.phase==="held") this.free(d);
        continue;
      }
      // A restored or remotely reassigned guest trip always takes priority.
      if(d.job) {
        const job=d.job;
        this.log("system","Reassigned to a guest · riders requeued",d.car.id,job.riders[0]);
        job.since=this.time;
        job.retryAfter=this.time+3;
        this.queue.push(job);
        this.free(d);
      }
      d.phase="held";
    }
  }
  change(s:Scenario){
    this.selected=s;
    this.log("system",scenarios[this.scenario]+" started");
    const mode=this.scenario;
    const burst=["rain","station","concert","commute"].includes(mode);
    if(burst) this.next.forEach((t,i)=>{if(Number.isFinite(t)) this.next[i]=Math.min(t,this.time+1+i%12);});
    if(mode==="outage") {
      for(const d of this.drivers.filter(d=>d.phase==="free"&&!reserve.has(d.car.id)).slice(0,10)){
        d.phase="offline";d.until=this.time+90;
        this.log("system","Driver went offline",d.car.id);
      }
    }
    if(mode==="gps") {
      for(const d of this.drivers.filter(d=>d.phase==="ride").slice(0,8)){
        d.lastFix=d.metres;d.lostUntil=this.time+55;
        this.log("system","GPS lost · holding last fix",d.car.id);
      }
    }
    if(mode==="cancel") {
      for(const d of this.drivers.filter(d=>d.phase==="pickup").slice(0,5)) this.reject(d);
    }
  }
  private request(id:number) {
    const mode=this.scenario;
    const local=["station","concert","commute"].includes(mode);
    const around=this.drivers.filter(d=>nearIds.includes(d.car.id));
    const choice=this.pick(local && around.length && this.random()<.44?around:this.drivers);
    const {road,type}=choice.car;
    const pickup=mod(choice.metres+95+this.random()*390,road.distance);
    const length=Math.min(road.distance*.78,(mode==="airport"?4200:520)+this.random()*(type==="bike"?1100:2600));
    const supply=this.drivers.filter(d=>d.car.type===type && d.phase==="free" && d.car.road===road).length;
    const price=quote(type,length,supply).fare;
    const budget=65+(id*47)%260;
    this.totals.requests++;
    this.next[id]=Infinity;
    if(price>budget && id%3===0) {
      this.totals.cancelled++;this.next[id]=this.time+40;
      this.log("cancel","Skipped a ₹"+price+" fare",undefined,id);return;
    }
    const riders=[id];
    const pooling=type==="cab" && id%4===1;
    if(type==="bus" || pooling){
      for(let i=0;i<this.next.length && riders.length<(pooling?2:4);i++){
        if(this.next[i]<=this.time+8 && (!pooling || i%2===1)){riders.push(i);this.next[i]=Infinity;this.totals.requests++;}
      }
    }
    const order:Order={road,kind:type,pickup,point:at(road,pickup),length,since:this.time,
      riders,
      fare:pooling && riders.length===2?Math.round(price*.75):price,patience:75+(id*37)%150,retryAfter:this.time+3};
    this.queue.push(order);
    this.log("request",type==="bus"?"Requested "+riders.length+" shuttle seats":pooling && riders.length===2?"Requested shared cab":"Requested a "+type,undefined,id);
  }
  private speed(d:Driver) {
    return d.car.speedKmh/3.6*(this.scenario==="traffic"?.32:this.scenario==="rain"?.62:1);
  }
  private dispatch(o:Order) {
    if(this.time-o.since>o.patience){
      this.totals.cancelled+=o.riders.length;
      for(const id of o.riders) this.next[id]=this.time+20;
      this.log("cancel","Wait limit reached",undefined,o.riders[0]);
      return false;
    }
    if(this.time<o.retryAfter) return true;
    const eligible=this.drivers.filter(d=>d.phase==="free" && d.lostUntil<=this.time && d.car.type===o.kind &&
      d.car.road===o.road && !reserve.has(d.car.id) && d.car.id!==o.rejected);
    const options=eligible.map(d=>{
      const left=mod(o.pickup-d.metres,o.road.distance);
      return {d,left,eta:left/this.speed(d),air:distanceKm(at(o.road,d.metres),o.point)};
    });
    if(!options.length) return true;
    const fastest=options.reduce((a,b)=>a.eta<=b.eta?a:b);
    const nearest=options.reduce((a,b)=>a.air<=b.air?a:b);
    const winner=this.policy==="eta"?fastest:nearest;
    if(winner.eta>o.patience-(this.time-o.since)) return true;
    const d=winner.d;
    d.phase="pickup";d.left=winner.left;d.job=o;
    this.totals.matches++;
    this.totals.secondsSaved+=Math.round(nearest.eta-winner.eta);
    this.log("match","Accepted · "+Math.ceil(winner.eta)+"s to pickup",d.car.id,o.riders[0]);
    if(this.random()<(this.scenario==="cancel"?.35:.035)) this.reject(d);
    return false;
  }
  private reject(d:Driver){
    const order=d.job!;
    this.log("cancel","Driver cancelled · matching again",d.car.id,order.riders[0]);
    order.rejected=d.car.id;order.retryAfter=this.time+6;
    this.queue.push(order);this.free(d);
  }
  private step(d:Driver) {
    if(d.lostUntil===this.time) this.log("system","GPS restored",d.car.id);
    if(d.phase==="held") return;
    if(d.phase==="offline"){
      if(this.time>=d.until){this.free(d);this.log("system","Back online",d.car.id);}
      return;
    }
    const o=d.job;
    if(d.phase==="free" || d.phase==="pickup" || d.phase==="ride") {
      const travel=Math.min(d.left,this.speed(d));
      d.metres=mod(d.metres+travel,d.car.road.distance);
      d.left-=travel;
      if(d.left>0 || !o) return;
      if(d.phase==="pickup"){
        d.phase="boarding";d.until=this.time+8;
        this.log("pickup","Arrived · boarding",d.car.id,o.riders[0]);
      } else {
        d.phase="payment";d.until=this.time+6;
        this.log("drop","Dropped off "+(o.kind==="bus"?1:o.riders.length)+" · checkout",d.car.id,o.riders[0]);
      }
      return;
    }
    if(!o || this.time<d.until) return;
    if(d.phase==="boarding"){
      d.phase="ride";d.left=o.length;
      this.totals.boarded+=o.riders.length;
      this.totals.waitSeconds+=(this.time-o.since)*o.riders.length;
      this.log("pickup","On board · "+(o.length/1000).toFixed(1)+" km",d.car.id,o.riders[0]);
      return;
    }
    this.totals.attempts++;
    if(d.phase==="payment" && this.random()<(this.scenario==="decline"?.8:.06)){
      this.totals.declined++;d.phase="retry";d.until=this.time+14;
      this.log("payment","Payment declined · retrying",d.car.id,o.riders[0]);return;
    }
    if(d.phase==="retry") this.totals.retries++;
    const exiting=o.kind==="bus"?o.riders.splice(0,1):o.riders;
    const total=o.fare*exiting.length;
    this.totals.completed+=exiting.length;
    this.totals.earned+=total;
    for(const id of exiting) this.next[id]=this.time+50+Math.floor(this.random()*145);
    this.log("payment","Paid ₹"+total+" · sandbox",d.car.id,exiting[0]);
    this.log("rating","Rated "+(this.random()<.78?5:4)+" stars",d.car.id,exiting[0]);
    if(o.kind==="bus" && o.riders.length){
      o.pickup=d.metres;o.length=Math.min(o.road.distance*.15,480+this.random()*420);
      d.left=o.length;d.phase="ride";
      this.log("pickup","Next shuttle stop · "+o.riders.length+" on board",d.car.id,o.riders[0]);
    } else this.free(d);
  }
  advance(seconds:number) {
    if(!this.drivers.length) return;
    for(let i=0;i<seconds;i++){
      const mode=this.scenario;
      this.time++;
      if(this.scenario!==mode) this.change("auto");
      for(const d of this.drivers) this.step(d);
      this.next.forEach((t,id)=>{if(t<=this.time) this.request(id);});
      const pending=this.queue;
      this.queue=[];
      for(const order of pending) if(this.dispatch(order)) this.queue.push(order);
    }
  }
  snapshot():Frame{
    const waiting:Frame["waiting"]=[];
    let onboard=0;
    for(const o of this.queue) waiting.push({point:o.point,id:o.riders[0],count:o.riders.length});
    const actors=this.drivers.map(d=>{
      const {car,phase,job,left}=d;
      if(job && (phase==="pickup" || phase==="boarding")) waiting.push({point:job.point,id:job.riders[0],count:job.riders.length,vehicle:car.id});
      if(phase==="ride") onboard+=job!.riders.length;
      if((phase==="payment" || phase==="retry") && job?.kind==="bus") onboard+=job.riders.length-1;
      const stale=d.lostUntil>this.time;
      return {car,phase,left,metres:stale?d.lastFix:d.metres,stale,
        mps:!stale && ["pickup","ride","free"].includes(phase)?this.speed(d):0,
        riders:job?.riders.slice()??[],fare:job?.fare??0,since:job?.since,pickup:job?.point,
        destination:job?at(job.road,job.pickup+job.length):undefined};
    });
    return {actors,waiting,onboard,events:this.events.slice(0,30),time:this.time,policy:this.policy,
      scenario:this.scenario,...this.totals};
  }
}
