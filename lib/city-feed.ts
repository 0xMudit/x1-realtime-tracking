import {appendSample,recentSamples} from "./telemetry";
import {hasRedis,transaction} from "./dispatch";
import {occupancy} from "./inventory";

type Sample={at:number;elapsed:number;source:"hit"|"miss"|"offline"|"direct"};
let streams=0;
const samples:Sample[]=[];
const inFlight=new Map<string,Promise<string[]>>();

const statsKey="x1:web:v1:city";
export async function sharedCityHealth(){
  const shared=await recentSamples<Sample>(statsKey);
  return cityHealth(Date.now(),shared);
}
export function cityHealth(now=Date.now(),shared?:Sample[]|null){
  const recent=shared??samples.filter(s=>s.at>now-60000);
  const hits=recent.filter(s=>s.source==="hit").length;
  const reads=hits+recent.filter(s=>s.source==="miss").length;
  const sorted=recent.map(s=>s.elapsed).sort((a,b)=>a-b);
  return {shared:!!shared,streams,snapshots:recent.length,redis:hasRedis,reads,hits,
    errors:recent.filter(s=>s.source==="offline").length,
    p95:sorted.length?Math.round(sorted[Math.ceil(sorted.length*.95)-1]*10)/10:null};
}

// Cache only the public list of occupied IDs. A booking always claims the
// authoritative board directly, even if a client saw an old snapshot.
async function snapshot(cell:string){
  const start=performance.now();
  let source:Sample["source"]="direct";
  const key="x1:held:v1:"+cell;
  try{
    if(hasRedis){
      try{
        const [raw]=await transaction([["GET",key]]);
        if(typeof raw==="string"){
          const ids=JSON.parse(raw);
          if(Array.isArray(ids) && ids.every(v=>typeof v==="string")){
            source="hit";
            return ids as string[];
          }
        }
        source="miss";
      }catch{source="offline";}
    }
    const ids=await occupancy(cell);
    if(source==="miss"){
      try{await transaction([["SET",key,JSON.stringify(ids),"EX",2]]);}
      catch{source="offline";}
    }
    return ids;
  }finally{
    const sample={at:Date.now(),elapsed:Math.round((performance.now()-start)*10)/10,source};
    samples.push(sample);
    if(hasRedis)void appendSample(statsKey,sample);
    if(samples.length>10000)samples.shift();
  }
}

function sharedSnapshot(cell:string){
  const existing=inFlight.get(cell);
  if(existing)return existing;
  const next=snapshot(cell).finally(()=>inFlight.delete(cell));
  inFlight.set(cell,next);
  return next;
}

export function cityFeed(cell:string,signal:AbortSignal){
  const encoder=new TextEncoder();
  let dispose=()=>{};
  const body=new ReadableStream<Uint8Array>({
    start(controller){
      streams++;
      let done=false;
      let timer:ReturnType<typeof setTimeout>;
      const finish=()=>{
        if(done)return;
        done=true;
        clearTimeout(timer);
        clearTimeout(limit);
        signal.removeEventListener("abort",close);
        streams--;
      };
      const close=()=>{
        if(done)return;
        finish();
        controller.close();
      };
      // Bound each function invocation. The browser renews the stream.
      const limit=setTimeout(()=>{
        if(done)return;
        controller.enqueue(encoder.encode("event: renew\ndata: {}\n\n"));
        close();
      },24000);
      dispose=finish;
      if(signal.aborted)return close();
      signal.addEventListener("abort",close,{once:true});
      async function send(){
        try{
          const held=await sharedSnapshot(cell);
          if(done)return;
          controller.enqueue(encoder.encode("data: "+JSON.stringify({held,time:Date.now()})+"\n\n"));
          timer=setTimeout(send,4000);
        }catch{close();}
      }
      void send();
    },
    cancel(){dispose();}
  });
  return new Response(body,{headers:{
    "Content-Type":"text/event-stream","Cache-Control":"private, no-store, no-transform",
    "X-Accel-Buffering":"no",
  }});
}
