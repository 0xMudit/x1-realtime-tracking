import { cellToBoundary, cellToLatLng, latLngToCell } from "h3-js";
import graph from "@/shared/rush-network.json";
import {distanceKm, type Point} from "@/shared/geo-client";
import {fleetSize, interval, runLimit, totalRequests, version, type Job, type Network, type Run, type Sample, type Step, type Zone} from "@/shared/rush";

// Keep every graph and H3 lookup scoped to its own run.
export function simulate(seed:number,pool:boolean,balance:boolean,network?:Network):Run {
  const {nodes,links}=network??graph as Network;
  const zones:Zone[]=[];
  const zoneAt=nodes.map(({point})=>{
    const cell=latLngToCell(...point,8);
    let index=zones.findIndex(z=>z.cell===cell);
    if(index<0) index=zones.push({cell,center:cellToLatLng(cell) as Point,nodes:[],boundary:cellToBoundary(cell) as Point[]})-1;
    return index;
  });
  zoneAt.forEach((z,n)=>zones[z].nodes.push(n));
  const zeroes=()=>zones.map(()=>0);

  function randomSequence(seed:number) {
    let state=seed;
    return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  }
  function requests(seed:number) {
    const random=randomSequence(seed);
    const pick=(n:number)=>Math.floor(random()*n);
    const waves=[[7,2,7,8,6],[9,13,7,14,9],[18,2,18,17,12]];
    return Array.from({length:totalRequests},(_,i)=>{
      const wave=Math.floor(i/100);
      const from=random()<.78 ? waves[wave][pick(5)] : pick(nodes.length);
      let to=pick(nodes.length);
      while(from===to) to=pick(nodes.length);
      const requested= i<32 ? 0 : (wave*60+pick(60))*interval;
      return {id:i+1,from,to,requested,share:random()<.8};
    }).sort((a,b)=>a.requested-b.requested || a.id-b.id);
  }

  // Model a queue moving from the station to the office district and India Gate.
  // One multiplier per H3 cell. A link takes the mean of its two endpoints.
  function traffic(at:number,zone:number) {
    const focus=at<900?7:at<1800?9:18;
    const km=distanceKm(zones[zone].center,nodes[focus].point);
    const wave=.55+.45*Math.cos((at%900-450)*Math.PI/450);
    return 1+Math.max(0,1-km/5)*wave*1.65*(at<2700?1:.15);
  }
  function seconds(i:number,at:number) {
    const {a,b,seconds}=links[i];
    return seconds*(traffic(at,zoneAt[a])+traffic(at,zoneAt[b]))/2;
  }

  // All pairs on a fixed, small directed graph. Reprice once per dispatch batch.
  function routes(at:number) {
    const cost=nodes.map((_,i)=>nodes.map((_,j)=>i===j?0:Infinity));
    const first=nodes.map(()=>nodes.map(()=>-1));
    links.forEach(({a,b},i)=>{cost[a][b]=seconds(i,at); first[a][b]=i;});
    for(let k=0;k<nodes.length;k++) for(let i=0;i<nodes.length;i++) for(let j=0;j<nodes.length;j++) {
      if(cost[i][k]+cost[k][j]<cost[i][j]) {
        cost[i][j]=cost[i][k]+cost[k][j];
        first[i][j]=first[i][k];
      }
    }
    function walk(start:number,a:number,b:number,steps:Step[]) {
      let t=start;
      while(a!==b) {
        const edge=first[a][b];
        if(edge<0 || steps.length>nodes.length*3) throw Error("Disconnected road network");
        const end=t+seconds(edge,t);
        steps.push({edge,start:t,end});
        a=links[edge].b;
        t=end;
      }
      return t;
    }
    return {cost,walk};
  }

  const pending=requests(seed);
  const queue:typeof pending=[];
  const initial=Array.from({length:fleetSize},(_,i)=>(i*7+seed)%nodes.length);
  const cabs=initial.map((node,id)=>({node,id,free:0}));
  const samples:Sample[]=[],jobs:Job[]=[];
  let pooled=0,moves=0,at=0;
  for(;at<=runLimit || queue.length || cabs.some(c=>c.free>at-interval);at+=interval) {
    if(at>runLimit*12) throw Error("Simulation failed to drain");
    while(pending.length && pending[0].requested<=at) queue.push(pending.shift()!);
    const {cost,walk}=routes(at);
    const arrivals=zeroes(),surge=zeroes(),supply=zeroes(),waiting=zeroes();
    for(const q of queue) waiting[zoneAt[q.from]]++;
    for(const c of cabs) if(c.free<=at) supply[zoneAt[c.node]]++;
    // Count each request exactly once in the rolling two-minute window.
    for(const q of queue) if(q.requested>at-120) arrivals[zoneAt[q.from]]++;
    for(const job of jobs) for(const r of job.riders) if(r.requested>at-120) arrivals[zoneAt[r.from]]++;
    for(let z=0;z<zones.length;z++) {
      const excess=Math.max(0,Math.max(waiting[z],arrivals[z])-supply[z]);
      surge[z]=1+Math.min(1.5,Math.round(10*excess/(supply[z]+3))/10);
    }
    while(queue.length) {
      const idle=cabs.filter(c=>c.free<=at);
      if(!idle.length) break;
      const q=queue.shift()!;
      const {from}=q;
      const nearest=idle.reduce((a,b)=>distanceKm(nodes[a.node].point,nodes[from].point)<=distanceKm(nodes[b.node].point,nodes[from].point)?a:b);
      const cab=idle.reduce((a,b)=>cost[a.node][from]<=cost[b.node][from]?a:b);
      const nearestPenalty=Math.round(cost[nearest.node][from]-cost[cab.node][from]);
      const steps:Step[]=[];
      const pickup=walk(at,cab.node,from,steps)+20;
      // Same pickup, both riders opted in. Evaluate both drop orders using
      // the traffic each passenger will experience at entry to each road.
      function plan(order:typeof queue) {
        const path:Step[]=[];
        let start=pickup,node=from;
        const riders=order.map(r=>{
          const solo:Step[]=[];
          const direct=walk(pickup,from,r.to,solo)-pickup;
          const arrival=walk(start,node,r.to,path);
          const detour=Math.max(0,(arrival-pickup)/direct-1);
          const factor=surge[zoneAt[from]];
          const km=solo.reduce((sum,s)=>sum+links[s.edge].km,0);
          const fare=Math.round((67+18*km)*factor*(order.length>1 ? .75 : 1));
          node=r.to; start=arrival;
          return {id:r.id,from,to:r.to,requested:r.requested,fare,factor,pickup,arrival,detour};
        });
        return {path,riders,end:start,to:node};
      }
      let choice=plan([q]),other=-1;
      if(pool && q.share) queue.forEach((r,i)=>{
        if(!r.share || r.from!==from) return;
        for(const order of [[q,r],[r,q]]) {
          const option=plan(order);
          if(option.riders.some(x=>x.detour>.25) || (other>=0 && option.end>=choice.end)) continue;
          choice=option; other=i;
        }
      });
      if(other>=0) {queue.splice(other,1); pooled+=2;}
      jobs.push({cab:cab.id,from:cab.node,to:choice.to,start:at,end:choice.end,
        riders:choice.riders,steps:steps.concat(choice.path),nearestPenalty});
      cab.free=choice.end; cab.node=choice.to;
    }
    // Send at most three idle cabs towards recent demand every 90 seconds.
    if(balance && at%90===0 && at<2700) {
      const predicted=zeroes();
      for(const c of cabs) if(c.free<at+180) predicted[zoneAt[c.node]]++;
      for(let k=0;k<3;k++) {
        const need=arrivals.map((n,i)=>n-predicted[i]);
        const z=need.indexOf(Math.max(...need));
        if(need[z]<=0) break;
        const target=zones[z].nodes[0];
        const cab=cabs.filter(c=>c.free<=at && zoneAt[c.node]!==z && predicted[zoneAt[c.node]]>1)
          .sort((a,b)=>cost[a.node][target]-cost[b.node][target])[0];
        if(!cab) break;
        const steps:Step[]=[];
        const end=walk(at,cab.node,target,steps);
        jobs.push({cab:cab.id,from:cab.node,to:target,start:at,end,riders:[],steps,nearestPenalty:0});
        predicted[zoneAt[cab.node]]--; predicted[z]++; moves++;
        cab.node=target; cab.free=end;
      }
    }
    const unassigned=zeroes(),idle=zeroes();
    for(const q of queue) unassigned[zoneAt[q.from]]++;
    for(const cab of cabs) if(cab.free<=at) idle[zoneAt[cab.node]]++;
    const done=jobs.reduce((n,j)=>n+j.riders.filter(x=>x.arrival<=at).length,0);
    const count=totalRequests-pending.length;
    samples.push({requests:count,waiting:queue.length,active:count-queue.length-done,done,pooled,moves,
      arrivals,queue:unassigned,idle,surge,traffic:zones.map((_,z)=>traffic(at,z))});
  }
  return {network,seed,pool,balance,version,initial,jobs,zones,samples,duration:at-interval};
}
