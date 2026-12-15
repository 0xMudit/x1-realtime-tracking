// npx tsx scripts/living-city-uat.ts
import {rate} from "../shared/rush";
import {bookedTravelMs, progress, travelMs} from "../shared/journey";
import assert from "node:assert/strict";
import {cityProfiles, nearIds} from "../shared/city-fleet";
import {LivingCity,actorPose,scenarios,type Scenario} from "../shared/living-city";
import type {RoutedVehicle} from "../components/demo-fleet";
import type {Point} from "../shared/geo-client";

const rings=Array.from({length:8},(_,i)=>{
  const x=28.6+i*.01,y=77.21;
  const points:Point[]=[[x,y],[x+.01,y],[x+.01,y+.01],[x,y+.01],[x,y]];
  return {points,distance:4200,duration:420};
});
const cars:RoutedVehicle[]=cityProfiles.map((p,i)=>{
  const road=rings[nearIds.includes(p.id)?0:1+i%7];
  return {id:p.id,type:p.type as RoutedVehicle["type"],road,speedKmh:p.nominalSpeedKmh,
    phase:(i*.618)%1,driver:p.driver,position:road.points[0]};
});
assert.equal(rate,1);
assert.equal(travelMs(rings[0]),420000);
assert.equal(travelMs({...rings[0],duration:12.75}),12750);
const approach={...rings[0],duration:110};
const booking={kind:"auto" as const,since:1000,road:rings[0],candidate:{id:"CAB-01",position:approach.points[0],approach}};
assert.equal(bookedTravelMs("auto",approach),27500);
assert.equal(progress({...booking,stage:"assigned"},14750),.5);
assert.equal(progress({...booking,stage:"ride"},53500),.5);
assert.equal(progress({...booking,stage:"ride"},106000),1);
assert.equal(travelMs(approach),110000);
for(const duration of [1,36,110,900,7200]){
  const road={...approach,duration};
  const cab={...booking,kind:"cab" as const,road,candidate:{...booking.candidate,approach:road}};
  assert.equal(bookedTravelMs("cab",road),30000);
  for(const stage of ["assigned","ride"] as const){
    assert.equal(progress({...cab,stage},16000),.5);
    assert.equal(progress({...cab,stage},31000),1);
  }
  for(const other of ["auto","bike","bus"] as const)assert.equal(bookedTravelMs(other,road),duration*250);
}
assert.equal(progress({...booking,kind:"cab",stage:"ride",since:21000,predictedEnd:31000},26000),.5);
console.log("PASS fixed 30s cab legs and reroute, other bookings 4×, receipt replay 1×");
const realtime=new LivingCity(cars);
const before=realtime.snapshot().actors.find(d=>d.car.id==="CAB-01")!;
realtime.advance(1);
const after=realtime.snapshot().actors.find(d=>d.car.id==="CAB-01")!;
assert(Math.abs(after.metres-before.metres-before.car.speedKmh/3.6)<.000001);
console.log("PASS 1× clock, route duration and one second of movement");
const engine=new LivingCity(cars);
engine.advance(145);
const initial=engine.snapshot();
assert.equal(initial.actors.length,100);
assert(initial.onboard>0 && initial.waiting.length>0);
const twin=new LivingCity([...cars].reverse());
twin.advance(145);
assert.deepEqual(initial,twin.snapshot());
assert(engine.claim(["CAB-01"]));
assert(!engine.claim(["CAB-01"]));
assert(!engine.claim(["CAB-02","CAB-01"]));
assert(engine.claim(["CAB-02"]));
engine.reconcile(["CAB-01"]);
assert(engine.claim(["CAB-02"]));
engine.reconcile(["CAB-01"]);
const phases=new Set<string>(),kinds=new Set<string>();
let lost=false,shared=false,reposition=false,breakSeen=false,hub=false,charging=false;
for(const mode of Object.keys(scenarios) as Scenario[]){
  engine.change(mode);
  for(let t=0;t<260;t++){
    engine.advance(1);
    const frame=engine.snapshot();
    const riders=frame.actors.flatMap(d=>d.riders);
    assert.equal(riders.length,new Set(riders).size);
    assert.equal(frame.actors.find(a=>a.car.id==="CAB-01")?.phase,"held");
    const remaining=frame.actors.filter(a=>a.car.type==="bus" && ["payment","retry"].includes(a.phase))
      .reduce((sum,a)=>sum+a.riders.length-1,0);
    assert.equal(frame.onboard,remaining+frame.actors.filter(a=>a.phase==="ride").reduce((sum,a)=>sum+a.riders.length,0));
    const queued=frame.waiting.filter(w=>!w.vehicle).reduce((sum,w)=>sum+w.count,0);
    assert.equal(frame.requests,frame.completed+frame.cancelled+riders.length+queued);
    assert(frame.events.length<=30);
    for(const actor of frame.actors){
      phases.add(actor.phase);
      reposition ||= !!actor.movingTo;
      breakSeen ||= actor.reason==="Lunch";
      charging ||= actor.reason==="Charging";
      assert(actor.energy>=0 && actor.energy<=100 && actor.cost>=0);
      hub ||= !!frame.queuePoint;
      if(actor.stale) lost=true;
      if(actor.riders.length>1) shared=true;
      if(actor.phase==="ride") kinds.add(actor.car.type);
      assert(actor.metres>=0 && actor.metres<actor.car.road.distance);
      if(t%30===0) assert(actorPose(actor).position.every(Number.isFinite));
    }
  }
}
assert.equal(kinds.size,4);
assert(hub && reposition && breakSeen && charging);
assert(engine.snapshot().forecast.some(f=>f.expected>0 && f.factor>=1));
assert.equal(engine.snapshot().actors.reduce((s,a)=>s+a.gross,0),engine.snapshot().earned);
console.log("PASS forecast, repositioning, hub, lunch, charging and driver payouts");
assert(shared && lost);
for(const phase of ["free","pickup","boarding","ride","payment","retry","held","offline"]) assert(phases.has(phase),phase);
const final=engine.snapshot();
assert(final.completed>100 && final.earned>0 && final.retries>0 && final.cancelled>0);
assert.equal(final.declined,final.retries+final.actors.filter(a=>a.phase==="retry").length);
engine.reconcile([]);
assert(engine.claim(["CAB-01"]));
console.log("PASS seeded replay, 100 passengers, all transport types, guest holds, disruptions and recovery",
  {completed:final.completed,retries:final.retries,requests:final.requests});
