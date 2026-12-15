"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {Activity,ArrowLeft,ArrowUpRight,Play} from "lucide-react";
import {cases,exercise,type Exercise} from "@/shared/experiments";
import type {cityHealth} from "@/lib/city-feed";
import type {metrics} from "@/lib/telemetry";
import "./room.css";

type CityMetrics=ReturnType<typeof cityHealth> & {pipeline?:{
  events:number;trips:number;age:number|null;lag:number|null;hits:number;misses:number;redis:boolean
}};
export default function Engineering(){
  const [data,setData]=useState<ReturnType<typeof metrics>>();
  const [feed,setFeed]=useState<CityMetrics>();
  const [online,setOnline]=useState(true);
  const [running,setRunning]=useState("");
  const [result,setResult]=useState<Awaited<ReturnType<typeof exercise>>>();
  const [price,setPrice]=useState(1);
  useEffect(()=>{
    let closed=false;
    const load=async()=>{
      try{
        const res=await fetch("/api/journeys",{cache:"no-store"});
        if(!res.ok)throw Error();
        const next=await res.json();
        if(!closed){setData(next);setOnline(true);}
      }catch{if(!closed)setOnline(false);}
    };
    async function loadFeed(){
      try{
        const response=await fetch("/api/city?metrics=1",{cache:"no-store",signal:AbortSignal.timeout(4500)});
        if(!response.ok)throw Error();
        const next=await response.json();
        if(!closed)setFeed(next);
      }catch{if(!closed)setFeed(undefined);}
    }
    const refresh=()=>{void load();void loadFeed();};
    refresh();
    const timer=setInterval(refresh,5000);
    return ()=>{closed=true;clearInterval(timer);};
  },[]);
  async function run(which:Exercise){
    setRunning(which);
    try{setResult(await exercise(which));}finally{setRunning("");}
  }
  const ms=(v?:number|null)=>v==null?"—":v+" ms";
  const cards=[
    ["Requests / sec",data?.rps.toFixed(2)],["In flight here",data?.active],["Trip writes / sec",data?.writes.toFixed(2)],
    ["Failed bookings",data?.failed],["P50",ms(data?.p50)],["P95",ms(data?.p95)],["P99",ms(data?.p99)],["Duplicate approvals",data?.duplicates],
  ];
  const max=Math.max(1,...(data?.bars??[]));
  return <main className="room"><div className="room-inner">
    <header><Link href="/"><ArrowLeft/> Ride demo</Link><a className="primary" href="/engineering/tour"><Play/> Watch X1 in action</a></header>
    <label className="eyeline"><Activity/> ENGINEERING / X1 KASHMIR</label>
    <h1>Control room</h1>
    <p>Book a ride in another tab to produce traffic. The rolling window covers the last 60 seconds. {data?.scope==="shared"?
      "Redis combined completed requests from "+data.instances+" reporting instances.":"Showing the responding instance only."}</p>
    <div className="tray">
      <div className="tray-top"><h2>Journey API</h2><b>{online?"Measured · updates every 5s":"Offline · last sample"}</b></div>
      <div className="stats">{cards.map(([name,value])=><div key={name}><small>{name}</small><strong>{value??"—"}</strong></div>)}</div>
      <div className="spark">{data?.bars.map((v,i)=><i key={i} title={v+" requests"} style={{height:Math.max(3,100*v/max)+"%"}}/>)}</div>
      <p>{data?.requests??0} requests · 2s bins · up to 10,000 samples. In flight counts active handlers on this instance.</p>
    </div>
    <div className="tray">
      <div className="tray-top"><h2>Shared availability</h2><b>{feed?feed.shared?"Measured · shared snapshots":"Measured · city API instance":"Waiting for city API"}</b></div>
      <div className="stats">
        <div><small>Open streams</small><strong>{feed?.streams??"—"}</strong></div>
        <div><small>Snapshots / min</small><strong>{feed?.snapshots??"—"}</strong></div>
        <div><small>Snapshot P95</small><strong>{ms(feed?.p95)}</strong></div>
        <div><small>Redis cache hits</small><strong>{feed?.reads?(100*feed.hits/feed.reads).toFixed(1)+"%":"—"}</strong></div>
      </div>
      <p>Open streams count connected maps on this instance. Snapshot timing includes server reads and excludes network delivery.
        {feed && (feed.redis?" "+feed.hits+" hits in "+feed.reads+" cache reads · "+feed.errors+" Redis errors.":" Redis is off. Reads use the reservation store directly.")}</p>
    </div>
    <div className="tray">
      <div className="tray-top"><h2>Fleet event pipeline</h2><b>{feed?.pipeline?"Measured · shared PostgreSQL":"No gateway connected"}</b></div>
      {feed?.pipeline ? <>
        <div className="stats">
          <div><small>Vehicle fixes / min</small><strong>{feed.pipeline.events}</strong></div>
          <div><small>Latest fix age</small><strong>{ms(feed.pipeline.age)}</strong></div>
          <div><small>Ingest lag P95</small><strong>{ms(feed.pipeline.lag)}</strong></div>
          <div><small>Redis hits / misses</small><strong>{feed.pipeline.redis?feed.pipeline.hits+" / "+feed.pipeline.misses:"Offline"}</strong></div>
        </div>
        <p>Last 60 seconds across workers · synthetic GPS time to database write. Cache counters cover the Redis lifetime.</p>
      </> : <p>Connect the streaming gateway to measure vehicle freshness and ingestion delay. The exercises below use a separate simulated feed.</p>}
    </div>
    <div className="tray">
      <div className="tray-top"><h2>Failure experiments</h2><b>Isolated · browser</b></div>
      <p>Simulate a fault on a separate event stream. The load test calls a local handler. Your live bookings stay untouched.</p>
      <div className="actions">{cases.map(c=><button key={c} disabled={!!running} onClick={()=>run(c)}>{running===c?"Running…":c}<ArrowUpRight/></button>)}</div>
      <section aria-live="polite">{result && <>
        <h3>{result.which} · {result.ms.toFixed(2)} ms measured</h3>
        {result.lines.map(t=><p key={t}>{t}</p>)}
        <div className="stats">{[["GPS age",ms(result.age)],["Injected lag",ms(result.lag)],["Duplicates / late",result.duplicates],["Mock Redis hits",result.hit==null?"—":result.hit+"%"]].map(([k,v])=><div key={k}><small>{k}</small><strong>{v}</strong></div>)}</div>
      </>}</section>
    </div>
    <div className="tray"><h2>Request cost · illustrative</h2>
      <p>At the sampled rate for 30 days, excluding storage, networking and compute.</p>
      <label>USD per million <input type="number" min="0" step=".1" value={price} onChange={e=>setPrice(Math.max(0,+e.target.value))}/></label>
      <strong> ≈ ${((data?.rps??0)*2.592*price).toFixed(2)} / month</strong>
    </div>
  </div></main>;
}
