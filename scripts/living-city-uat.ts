// npx tsx scripts/living-city-uat.ts
import {packFleet,unpackFleet} from "../shared/city-room";
import {demoPool,matchPool,remainingPool} from "../shared/pooling";
import {rate} from "../shared/rush";
import {legEnd, progress, travelMs} from "../shared/journey";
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
assert.equal(rate,30,"Rush Hour defaults to 30× independently of the living city");
assert.equal(travelMs(rings[0]),420000);
assert.equal(travelMs({...rings[0],duration:12.75}),12750);
for(const kind of ["cab","auto","bike","bus"] as const){
  for(const duration of [1,36,110,900,7200]){
    const road={...rings[0],duration};
    const booking={kind,since:1000,road,candidate:{id:kind.toUpperCase()+"-01",position:road.points[0],approach:road}};
    for(const stage of ["assigned","ride"] as const){
      const leg={...booking,stage};
      assert.equal(legEnd(leg),31000);
      assert.equal(progress(leg,16000),.5);
      assert.equal(progress(leg,31000),1);
    }
    const rerouted={...booking,stage:"ride" as const,since:21000,predictedEnd:31000};
    assert.equal(progress(rerouted,26000),.5);
    assert.equal(legEnd(rerouted),31000);
    assert.equal(travelMs(road),duration*1000);
  }
}
console.log("PASS 30s pickup and ride for every visitor vehicle, reroute deadline and 30× Rush Hour");
const corridor={points:[[28.61,77.22],[28.67,77.22]] as Point[],duration:700,distance:6670};
assert.equal(matchPool(corridor,[{name:"Reverse",from:corridor.points[1],to:corridor.points[0]}]),undefined);
const matched=demoPool(corridor)!;
assert(matched.board>0 && matched.exit>matched.board && matched.exit<1 && matched.walkMetres<=400);
assert.equal(remainingPool(matched,matched.board).board,0);
assert.equal(remainingPool(matched,matched.exit).exit,0);
assert.notDeepEqual(matched,demoPool({...corridor,distance:6671}));
console.log("PASS ordered pool stops, walking limit and detour progress");
const canonical=unpackFleet(packFleet(cars));
const source=new LivingCity(canonical);
source.advance(145);source.change("rain");source.advance(61);
const copy=LivingCity.restore(unpackFleet(JSON.parse(JSON.stringify(packFleet(cars)))),source.checkpoint(canonical));
source.advance(60);copy.advance(60);
assert.deepEqual(JSON.parse(JSON.stringify(copy.snapshot())),JSON.parse(JSON.stringify(source.snapshot())));
console.log("PASS cold join and deterministic replay of shared city with rain");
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
assert(final.pickupSamples>100 && final.pickupError>0 && final.lastPickup);
console.log("PASS observed pickup errors",final.pickupSamples,"arrivals",final.lastPickup);
assert(final.completed>100 && final.earned>0 && final.retries>0 && final.cancelled>0);
assert.equal(final.declined,final.retries+final.actors.filter(a=>a.phase==="retry").length);
engine.reconcile([]);
assert(engine.claim(["CAB-01"]));
console.log("PASS seeded replay, 100 passengers, all transport types, guest holds, disruptions and recovery",
  {completed:final.completed,retries:final.retries,requests:final.requests});
