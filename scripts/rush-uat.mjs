// node scripts/rush-uat.mjs https://x1-kashmir.vercel.app
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isValidCell} from "h3-js";

const base=process.argv[2] || "http://localhost:3000";
const {links}=JSON.parse(readFileSync(new URL("../shared/rush-network.json",import.meta.url)));
let firstDemand;
for(const pool of [1,0]) for(const balance of [1,0]) {
  const res=await fetch(new URL("/api/rush?seed=21&pool="+pool+"&balance="+balance,base));
  assert.equal(res.status,200);
  const {run,serverTime}=await res.json();
  assert(Number.isFinite(serverTime));
  assert.equal(run.initial.length,64);
  assert(run.zones.every(z=>isValidCell(z.cell)));
  const riders=run.jobs.flatMap(j=>j.riders);
  assert.equal(riders.length,300);
  assert.equal(new Set(riders.map(r=>r.id)).size,300);
  const demand=riders.map(r=>[r.id,r.from,r.to,r.requested]).sort((a,b)=>a[0]-b[0]);
  if(firstDemand) assert.deepEqual(demand,firstDemand);
  firstDemand=demand;
  const cabs=run.initial.map(node=>({node,end:0}));
  for(const j of run.jobs) {
    const cab=cabs[j.cab];
    assert(j.start>=cab.end);
    assert.equal(j.from,cab.node);
    let last=j.start;
    for(const s of j.steps) {
      const edge=links[s.edge];
      assert(s.start>=last && s.end>s.start);
      assert.equal(cab.node,edge.a);
      cab.node=edge.b;
      last=s.end;
    }
    assert.equal(j.end,last);
    assert.equal(j.to,cab.node);
    cab.end=j.end;
    assert(j.riders.length<=2);
    for(const rider of j.riders) {
      assert(rider.pickup>=rider.requested && rider.arrival>rider.pickup && rider.arrival<=j.end);
      assert(rider.factor>=1 && rider.factor<=2.5 && rider.fare>0);
      assert(rider.detour<=.25 && rider.from===j.riders[0].from);
      assert(j.steps.some(s=>s.end===rider.arrival && links[s.edge].b===rider.to));
    }
  }
  for(const s of run.samples) {
    assert.equal(s.requests,s.waiting+s.active+s.done);
    assert.equal(s.waiting,s.queue.reduce((a,b)=>a+b,0));
  }
  const last=run.samples.at(-1);
  assert.equal(last.done,300);
  assert.equal(last.idle.reduce((a,b)=>a+b,0),64);
  assert.equal(last.pooled>0,!!pool);
  assert.equal(last.moves>0,!!balance);
  assert(run.jobs.some(j=>j.nearestPenalty>0));
  assert(run.samples.some(s=>s.surge.some(x=>x>1)));
  console.log("PASS", {pool,balance,completed:last.done,pooled:last.pooled,moves:last.moves,peakQueue:Math.max(...run.samples.map(s=>s.waiting)),duration:run.duration});
}
const invalid=await fetch(new URL("/api/rush?seed=33",base));
assert.equal(invalid.status,400);
