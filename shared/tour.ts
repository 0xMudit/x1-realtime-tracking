import {cellToBoundary,gridDisk,latLngToCell} from "h3-js";
import graph from "./rush-network.json";
import type {Network,Link} from "./rush";
import type {Point} from "./geo-client";
import {quote} from "./journey";
import {SandboxLedger} from "./experiments";

export const {nodes,links}=graph as Network;
export const pickup=7,drop=18;
export const chapters=[
  [0,"A city in motion"],[10,"Request a ride"],[20,"Search nearby cells"],[31,"Select a driver"],
  [43,"Close a road"],[53,"Find a detour"],[68,"Retry checkout"],[80,"Inspect the trace"],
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
    "Connaught Place to India Gate · "+km.toFixed(1)+" km. The passenger locks a ₹"+booking.fare+" sample fare.",
    "H3 searches "+cells.length+" cells at resolution 8. "+candidates.length+" drivers fall inside the search area.",
    "CAB-"+String(winner.id+1).padStart(2,"0")+" wins with a "+Math.round(winner.seconds)+"s road ETA from "+nodes[winner.id].name+".",
    "The link toward "+nodes[blocked.b].name+" closes. Both directions leave the routing graph.",
    "Dijkstra finds a new path via "+nodes[alternative.path[0].b].name+". The road estimate changes from "+Math.round(original.seconds)+"s to "+Math.round(alternative.seconds)+"s. Fare stays ₹"+fare+".",
    "Approval "+receipt+" loses its response. Retrying the same trip returns "+retry+" · "+ledger.charges+" sandbox charge.",
    "Ride completed. The timings below measure local calculations. The 90-second timeline is guided playback."
  ];
  return {trace,booking,winner,original,alternative,blocked,candidates,boundaries:cells.map(c=>cellToBoundary(c) as Point[]),timings,charges:ledger.charges};
}
