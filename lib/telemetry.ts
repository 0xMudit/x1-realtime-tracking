// Bounded to one function instance. No coordinates, tokens or trip identifiers.
type Sample={at:number;elapsed:number};
const windowMs=60000;
const events:Sample[]=[];
const counted={writes:[] as number[],rejected:[] as number[],duplicates:[] as number[]};
let active=0;
export function count(kind:keyof typeof counted){
  counted[kind].push(Date.now());
  if(counted[kind].length>10000)counted[kind].shift();
}
export async function instrument(handler:()=>Promise<Response>){
  const start=performance.now();
  active++;
  try{return await handler();}
  finally{
    active--;
    events.push({at:Date.now(),elapsed:performance.now()-start});
    if(events.length>10000)events.shift();
  }
}
export function metrics(){
  const now=Date.now(),cutoff=now-windowMs;
  while(events.length && events[0].at<=cutoff)events.shift();
  const values=events.map(e=>e.elapsed).sort((a,b)=>a-b);
  const pct=(p:number)=>values.length?Math.round(values[Math.ceil(values.length*p)-1]*10)/10:null;
  const hits=(items:number[])=>items.filter(t=>t>cutoff).length;
  const bars=Array<number>(30).fill(0);
  for(const e of events)bars[Math.min(29,Math.floor((e.at-cutoff)/2000))]++;
  return {rps:events.length/60,requests:events.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),active,
    writes:hits(counted.writes)/60,failed:hits(counted.rejected),duplicates:hits(counted.duplicates),bars};
}
