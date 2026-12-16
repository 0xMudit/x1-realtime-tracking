import {cellToBoundary,gridDisk,latLngToCell} from "h3-js";
import graph from "./rush-network.json";
import type {Network,Link} from "./rush";
import type {Point} from "./geo-client";
import {quote} from "./journey";
import {SandboxLedger} from "./experiments";

export const {nodes,links}=graph as Network;
export const pickup=7,drop=18;
export const chapters=[
  [0,"Load the road graph"],[7,"Set pickup and destination"],[14,"Calculate a route and quote"],
  [20,"Search nearby H3 cells"],[26,"Rank eligible drivers"],[31,"Assign the best match"],
  [38,"Stream the driver approach"],[43,"Detect a road closure"],[48,"Check route impact"],
  [53,"Recompute the route"],[68,"Submit checkout"],[74,"Retry safely"],
  [80,"Inspect the event trace"],[86,"Review measured timings"],
] as const;

// Shortest driving time on the directed sample graph. The closure removes
// both directions of a link and leaves the original graph untouched.
export function fastest(from:number,to:number,blocked?:Link){
  const cost=nodes.map((_,i)=>i===from?0:Infinity);
  const via:Link[]=[];
  const open=new Set(nodes.map((_,i)=>i));
  while(open.size){
    const u=[...open].reduce((a,b)=>cost[a]<cost[b]?a:b);
    open.delete(u);
    if(u===to)break;
    for(const edge of links){
      if(edge.a!==u || (blocked && (edge===blocked || (edge.a===blocked.b && edge.b===blocked.a))))continue;
      const next=cost[u]+edge.seconds;
      if(next<cost[edge.b]){cost[edge.b]=next;via[edge.b]=edge;}
    }
  }
  if(!Number.isFinite(cost[to]))throw Error("No path in sample");
  const path:Link[]=[];
  for(let i=to;i!==from;i=via[i].a)path.unshift(via[i]);
  return {path,seconds:cost[to],points:path.flatMap(l=>l.points)};
}

export function buildTour(){
  const timings:number[]=[];
  function measure<T>(fn:()=>T){
    const start=performance.now();
    const value=fn();timings.push(performance.now()-start);
    return value;
  }
  const original=measure(()=>fastest(pickup,drop));
  const km=original.path.reduce((s,e)=>s+e.km,0);
  const fare=quote("cab",km*1000,4).fare;
  const origin=latLngToCell(...nodes[pickup].point,8);
  const cells=measure(()=>gridDisk(origin,3));
  const candidates=measure(()=>nodes.flatMap(({point},i)=>
    i!==pickup && cells.includes(latLngToCell(...point,8))?[{id:i,...fastest(i,pickup)}]:[]
  ).sort((a,b)=>a.seconds-b.seconds));
  const winner=candidates[0];
  const booking={driver:winner.id,fare,from:pickup,to:drop};
  const blocked=original.path[0];
  const alternative=measure(()=>fastest(pickup,drop,blocked));
  const ledger=new SandboxLedger();
  const receipt=measure(()=>ledger.approve("sample-trip"));
  const retry=measure(()=>ledger.approve("sample-trip"));
  const trace=[
    "Delhi · "+nodes.length+" road junctions and "+links.length+" directed links.",
    "A passenger selects Connaught Place and India Gate. The request includes pickup, destination, and cab type.",
    "The sample road graph returns a "+km.toFixed(1)+" km route and a ₹"+booking.fare+" illustrative fare.",
    "H3 searches "+cells.length+" resolution-8 cells around pickup to narrow the spatial search.",
    candidates.length+" candidates are ranked by road travel time. The map shows the shortlist before assignment.",
    "CAB-"+String(winner.id+1).padStart(2,"0")+" is assigned with a "+Math.round(winner.seconds)+"s road ETA from "+nodes[winner.id].name+".",
    "The assigned vehicle advances along its road geometry while the passenger receives trip updates.",
    "The link toward "+nodes[blocked.b].name+" closes. Both directions are removed from route search.",
    "The blocked edge intersects the original path, so the dispatcher needs a fresh route calculation.",
    "Dijkstra finds a detour via "+nodes[alternative.path[0].b].name+". Estimated travel changes from "+Math.round(original.seconds)+"s to "+Math.round(alternative.seconds)+"s.",
    "Checkout approval "+receipt+" succeeds in the local sandbox ledger, then its response is dropped.",
    "The same trip is retried. Idempotency returns "+retry+" and keeps the ledger at "+ledger.charges+" charge.",
    "The replay brings together matching, route recovery, trip updates, and safe checkout behavior.",
    "The values below time local calculations. This 90-second guided tour is illustrative, not a production benchmark."
  ];
  return {trace,booking,winner,original,alternative,blocked,candidates,boundaries:cells.map(c=>cellToBoundary(c) as Point[]),timings,charges:ledger.charges};
}
