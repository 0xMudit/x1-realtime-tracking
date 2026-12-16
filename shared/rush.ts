import type { Point } from "./geo-client";

export const rate = 30;
export const interval = 15;
export const totalRequests = 300;
export const fleetSize = 64;
export const runLimit = 3600;
export const version = 2;

export type Node = {name:string; point:Point};
export type Link = {a:number; b:number; seconds:number; km:number; points:Point[]};
export type Network = { nodes:Node[]; links:Link[] };
export type Rider = {
  id:number; from:number; to:number; requested:number; fare:number; factor:number;
  pickup:number; arrival:number; detour:number;
};
export type Step = {edge:number; start:number; end:number};
export type Job = {
  cab:number; from:number; to:number; start:number; end:number;
  riders:Rider[]; steps:Step[]; nearestPenalty:number;
};
export type Zone = {
  cell:string; center:Point; nodes:number[]; boundary:Point[];
};
export type Sample = {
  requests:number; waiting:number; active:number; done:number; pooled:number; moves:number;
  arrivals:number[]; queue:number[]; idle:number[]; surge:number[]; traffic:number[];
};
export type Run = {
  network?:Network; center?:Point;
  version:number; seed:number; pool:boolean; balance:boolean; jobs:Job[]; initial:number[];
  zones:Zone[]; samples:Sample[]; duration:number;
};
export type Reply = {run:Run; serverTime:number; computeMs:number};
export function currentSample(run:Run,time:number) {
  return run.samples[Math.min(run.samples.length-1,Math.max(0,Math.floor(time/interval)))];
}
export const cabLabel=(i:number)=>"CAB-"+String(i+1).padStart(2,"0");
export const stamp=(s:number)=>[Math.floor(s/60),Math.floor(s%60)].map(n=>String(n).padStart(2,"0")).join(":");
