import {AsyncLocalStorage} from "node:async_hooks";
import {randomUUID} from "node:crypto";
import {after} from "next/server";
import {hasRedis,transaction} from "./dispatch";

// Each completed request contributes one record. Merge raw samples before
// taking percentiles. Neither a trip ID nor any request data leaves the process.
type Counters={writes:number;rejected:number;duplicates:number};
type Sample=Counters & {at:number;elapsed:number;instance:string};
const instance=randomUUID().slice(0,12);
const context=new AsyncLocalStorage<Counters>();
const events:Sample[]=[];
const windowMs=60000;
const key="x1:web:v1:journeys";
let active=0;
export function count(kind:keyof Counters){
  const counters=context.getStore();
  if(counters)counters[kind]++;
}
export async function instrument(handler:()=>Promise<Response>){
  const start=performance.now();
  const counters={writes:0,rejected:0,duplicates:0};
  active++;
  try{return await context.run(counters,handler);}
  finally{
    active--;
    const sample={...counters,at:Date.now(),elapsed:Math.round((performance.now()-start)*10)/10,instance};
    events.push(sample);
    if(events.length>10000)events.shift();
    if(hasRedis)after(()=>appendSample(key,sample));
  }
}

export async function appendSample(key:string,sample:object){
  try{
    await transaction([["LPUSH",key,JSON.stringify(sample)],["LTRIM",key,0,9999],["EXPIRE",key,90]]);
  }catch{/* Keep instance metrics during an outage. */}
}
export async function recentSamples<T extends {at:number}>(key:string){
  if(!hasRedis)return null;
  try{
    const [values]=await transaction([["LRANGE",key,0,9999]]);
    if(!Array.isArray(values))return null;
    const cutoff=Date.now()-windowMs;
    return values.map(v=>JSON.parse(v) as T).filter(s=>s.at>cutoff);
  }catch{return null;}
}
export function aggregate(items:Sample[],scope:"shared"|"instance",now=Date.now()){
  const cutoff=now-windowMs;
  const samples=items.filter(s=>s.at>cutoff);
  const values=samples.map(e=>e.elapsed).sort((a,b)=>a-b);
  const pct=(p:number)=>values.length?values[Math.ceil(values.length*p)-1]:null;
  const total=(name:keyof Counters)=>samples.reduce((sum,s)=>sum+s[name],0);
  const bars=Array<number>(30).fill(0);
  for(const e of samples)bars[Math.min(29,Math.floor((e.at-cutoff)/2000))]++;
  return {scope,instances:new Set(samples.map(s=>s.instance)).size,
    rps:samples.length/60,requests:samples.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),active,
    writes:total("writes")/60,failed:total("rejected"),duplicates:total("duplicates"),bars};
}
export function metrics(){return aggregate(events,"instance");}
export async function webMetrics(){
  const samples=await recentSamples<Sample>(key);
  return samples?aggregate(samples,"shared"):metrics();
}
