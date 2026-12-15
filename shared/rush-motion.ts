import graph from "./rush-network.json";
import { distanceKm, roadPose, type Point } from "./geo-client";
import type { Job, Network, Run, Sample } from "./rush";

export const networkOf=(run:Run):Network=>run.network??graph as Network;
export function indexFleet(run:Run) {
  const schedule=run.initial.map(()=>[] as Job[]);
  for(const job of run.jobs) schedule[job.cab].push(job);
  return schedule;
}

// Project a noisy fix onto the closest segment of its assigned street link.
// Use a local tangent plane in metres to compare distances at Delhi's latitude.
export function snapToRoad(fix:Point,road:Point[]):Point {
  const xScale=111320*Math.cos(fix[0]*Math.PI/180);
  let best=Infinity,result=road[0];
  for(let i=1;i<road.length;i++) {
    const a=road[i-1],b=road[i];
    const x=(a[1]-fix[1])*xScale,y=(a[0]-fix[0])*111320;
    const dx=(b[1]-a[1])*xScale,dy=(b[0]-a[0])*111320;
    const u=Math.max(0,Math.min(1,-(x*dx+y*dy)/Math.max(.0001,dx*dx+dy*dy)));
    const d=(x+u*dx)**2+(y+u*dy)**2;
    if(d<best) {
      best=d;
      result=[a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])];
    }
  }
  return result;
}

export function poseAt(schedule:Job[],initial:number,t:number,network:Network) {
  const {nodes,links}=network;
  const job=schedule.findLast(j=>j.start<=t);
  const moving=job && job.end>t;
  const step=moving && job.steps.find(s=>s.start<=t && t<s.end);
  const node=moving?(job.riders[0]?.from??job.from):job?.to??initial;
  const road=step?links[step.edge].points:null;
  const pose=step?roadPose(road!, (t-step.start)/(step.end-step.start)):{position:nodes[node].point,heading:0};
  if(!road || !job) return {...pose,raw:pose.position,correction:0,job:moving?job:null};
  const phase=t*.08+job.cab*7;
  const raw:Point=[pose.position[0]+Math.sin(phase)*.00019,pose.position[1]+Math.cos(phase*.8)*.00024];
  const position=snapToRoad(raw,road);
  return {position,heading:pose.heading,raw,correction:distanceKm(position,raw)*1000,job};
}

// Re-estimate future links using current congestion. The current link's
// speed was fixed when the vehicle entered it.
export function eta(job:Job,t:number,frame:Sample,zoneAt:number[],network:Network) {
  const {links}=network;
  let remaining=0,previous=job.start;
  for(const step of job.steps) {
    const link=links[step.edge];
    remaining+=Math.max(0,step.start-Math.max(t,previous));
    previous=step.end;
    if(t>=step.end) continue;
    remaining+=t>=step.start?step.end-t:
      link.seconds*(frame.traffic[zoneAt[link.a]]+frame.traffic[zoneAt[link.b]])/2;
  }
  return Math.ceil(remaining/60);
}
