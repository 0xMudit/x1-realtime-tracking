import assert from "node:assert/strict";
import {cases,exercise} from "../shared/experiments";
import {buildTour,chapters} from "../shared/tour";
import {clears} from "../shared/detour";
import {quote} from "../shared/journey";
import {aggregate,metrics,instrument} from "../lib/telemetry";

async function test(){
  const run=buildTour();
  assert.equal(run.trace.length,chapters.length);
  assert.equal(chapters[0][0],0);
  assert(chapters.every(([start],i)=>start<90 && (!i || start>chapters[i-1][0])));
  assert(run.candidates.length>1);
  assert.equal(run.winner.seconds,Math.min(...run.candidates.map(c=>c.seconds)));
  assert(!run.alternative.path.includes(run.blocked));
  assert.equal(run.charges,1);
  assert.equal(run.boundaries.length,37);
  assert(run.alternative.seconds>=run.original.seconds);
  console.log("PASS cached Delhi tour",run.trace.slice(2,7));
  const route={distance:300,duration:30,points:[[28.6,77.22],[28.61,77.22]] as [number,number][]};
  assert(!clears(route,[28.605,77.22]));
  assert(clears(route,[28.605,77.23]));
  assert(quote("cab",2000,3,{pressure:2,rain:true}).fare>quote("cab",2000,3).fare);
  const checks=["rejoined","1 charge","rejected","snapshot 12","Restored","10,000"];
  for(const [i,c] of cases.entries()){
    const result=await exercise(c);
    assert(result.lines.join(" ").includes(checks[i]));
    console.log("PASS",c,result.lines);
  }
  const joined=aggregate(["a","b","a"].map((instance,i)=>({
    at:100000+i,instance,writes:1,elapsed:i+1,rejected:i===2?1:0,duplicates:0
  })),"shared",100100);
  assert.deepEqual([joined.instances,joined.requests,joined.p50,joined.p95,joined.failed,joined.writes],[2,3,2,3,1,.05]);
  await instrument(async()=>new Response("ok"));
  const sample=metrics();
  assert.equal(sample.active,0);
  assert.equal(sample.requests,1);
  assert.equal(sample.bars.reduce((a,b)=>a+b),1);
}
void test();
