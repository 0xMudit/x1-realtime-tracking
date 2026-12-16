"use client";

import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft,ArrowUpRight,Check,CloudOff,Layers,Pause,Play,Radio,RotateCcw,Share2,Users,Zap} from "lucide-react";
import {cabLabel,currentSample,rate,stamp,totalRequests,version,type Job,type Reply,type Run} from "@/shared/rush";
import {savedPickup} from "./pickup";
import {cityArea} from "@/shared/city-fleet";
import type {Point} from "@/shared/geo-client";
import {eta,indexFleet,networkOf,poseAt} from "@/shared/rush-motion";
import RushMap,{tone} from "./rush-map";

type Session={run:Run;start:number;offset:number;milliseconds:number};
function urlFor(run:Run,start:number) {
  return "#rush/"+[run.seed,+run.pool,+run.balance,start,...(run.center??[])].join("/");
}

type Area={point?:Point;label:string};
function rounded(point:Point):Point {return [+point[0].toFixed(2),+point[1].toFixed(2)];}

export default function RushHour({room}:{room:string}) {
  const [area,setArea]=useState<Area>();
  const parts=/^rush\/(\d{1,2})\/([01])\/([01])\/(\d{13})(?:\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?))?$/.exec(room);
  const lat=parts?.[5],lon=parts?.[6];
  const [locate,requestLocation]=useState(0);
  const [warning,setWarning]=useState("");
  useEffect(()=>{
    let active=true;
    const delhi={label:"Delhi"};
    function local(point:Point,city?:string) {
      if(!active) return;
      const center=rounded(point);
      setArea({point:center,label:city||"Local area"});
      if(!city) void cityArea(center).then(a=>{
        if(active && a.name!=="City") setArea({point:center,label:a.name});
      });
    }
    function fallback() {
      if(!active) return;
      setWarning("Location unavailable. Showing the Delhi sample.");
      setArea(delhi);
    }
    const timer=setTimeout(()=>{
      if(!locate && room!=="rush") {
        if(lat && lon && Math.abs(+lat)<=84 && Math.abs(+lon)<=180) local([+lat,+lon]);
        else setArea(delhi);
        return;
      }
      const saved=savedPickup();
      if(saved && !locate) return local(saved.point,saved.city);
      if(!navigator.geolocation) return fallback();
      navigator.geolocation.getCurrentPosition(({coords})=>local([coords.latitude,coords.longitude]),fallback,
        {timeout:9000,maximumAge:60000});
    },0);
    return ()=>{active=false;clearTimeout(timer);};
  },[room,lat,lon,locate]);
  const sample=<a href="#rush/delhi">Use Delhi sample</a>;
  if(!area) return <div className="rush-loading"><Zap size={28}/>Finding your area…{sample}</div>;
  return <RunLoader key={String(area.point)} area={area} seed={Number(parts?.[1]??21)}
    pool={parts?.[2]!=="0"} balance={parts?.[3]!=="0"} start={locate?0:Number(parts?.[4]??0)}
    warning={warning} locate={()=>{
      setWarning("");setArea(undefined);requestLocation(n=>n+1);
    }}/>;
}

type LocationControls={area:Area;locate:()=>void;warning:string};
function RunLoader({area,seed,pool,balance,start,warning,locate}:LocationControls & {
  seed:number;pool:boolean;balance:boolean;start:number;
}) {
  const center=area.point?.join(",");
  const [unroutable,setUnroutable]=useState(false);
  const [data,setData]=useState<Session|null>(null);
  const [connection,setConnection]=useState("Connecting");
  const [retry,refresh]=useState(0);
  useEffect(()=>{
    let active=true;
    const key="x1.rush.v"+version;
    let controller:AbortController;
    function fallback() {
      setConnection("Offline");
      try {
        const saved:Session=JSON.parse(localStorage.getItem(key)??"null");
        if(saved?.run.version===version && saved.run.center?.join(",")===center && saved.run.seed===seed && saved.run.pool===pool && saved.run.balance===balance)
          setData(prev=>prev??{...saved,start:start||saved.start});
      } catch { /* An unavailable cache can be retried online. */ }
    }
    async function load() {
      controller?.abort();
      controller=new AbortController();
      const signal=controller.signal;
      const sent=Date.now();
      const current=controller;
      const timeout=setTimeout(()=>current.abort(),30000);
      try {
        const locationQuery=center?"&lat="+center.replace(",","&lon="):"";
        const res=await fetch("/api/rush?seed="+seed+"&pool="+Number(pool)+"&balance="+Number(balance)+locationQuery,{signal,cache:"no-store"});
        if(!res.ok) {
          if(active && !signal.aborted) setUnroutable(res.status===503);
          throw Error();
        }
        const {run,serverTime,computeMs}:Reply=await res.json();
        if(!active || signal.aborted || run.version!==version) return;
        const offset=serverTime+Math.max(0,Date.now()-sent-computeMs)/2-Date.now();
        const session={run,offset,start:start||serverTime,milliseconds:computeMs};
        setData(prev=>prev?{...prev,offset}:session);

        setConnection("Synced");
        try {localStorage.setItem(key,JSON.stringify(session));} catch { /* Optional local playback. */ }
      } catch {if(active && controller.signal===signal) fallback();}
      finally {clearTimeout(timeout);}
    }
    const offline=()=>setConnection("Offline");
    const visible=()=>{if(!document.hidden) void load();};
    window.addEventListener("offline",offline);
    window.addEventListener("online",load);
    document.addEventListener("visibilitychange",visible);
    void load();
    return ()=>{
      active=false;controller.abort();
      window.removeEventListener("offline",offline);
      window.removeEventListener("online",load);
      document.removeEventListener("visibilitychange",visible);
    };
  },[seed,pool,balance,start,retry,center]);
  if(!data) return <div className="rush-loading"><Zap size={30}/><strong>{connection==="Offline"?unroutable?"Couldn’t connect local roads within 20 km":"Couldn’t load the simulation":center?"Routing roads around "+area.label+"…":"Starting Rush Hour…"}</strong>
    {connection==="Offline" && <button onClick={()=>{setConnection("Connecting");refresh(v=>v+1);}}>Retry</button>}
    {center && <a href="#rush/delhi">Use Delhi sample</a>}</div>;
  return <Console area={area} locate={locate} warning={warning} session={data} connection={connection} retry={()=>refresh(v=>v+1)}/>;
}

function Console({session,connection,retry,area,locate,warning}:LocationControls & {session:Session;connection:string;retry:()=>void}) {
  const {run,offset,start}=session;
  const network=networkOf(run);
  const {nodes}=network;
  const schedules=useMemo(()=>indexFleet(run),[run]);
  const zoneAt=useMemo(()=>networkOf(run).nodes.map((_,n)=>run.zones.findIndex(z=>z.nodes.includes(n))),[run]);
  const panelRef=useRef<HTMLElement>(null);
  const [cursor,setCursor]=useState<{time:number;since:number;speed:number}|null>(null);
  const [replayRate,setReplayRate]=useState<number>(rate);
  const [time,setTime]=useState(0);
  const [heat,setHeat]=useState(true);
  const [gps,setGps]=useState(false);
  const [focused,setFocus]=useState<Job|null>(null);
  const [zone,setZone]=useState(-1);
  const [panel,setPanel]=useState<"zones"|"rides">("zones");
  const [copied,setCopied]=useState(false);
  const [manual,setManual]=useState("");
  const timer=useRef(0);
  const done=time>=run.duration;
  const speed=done?0:cursor?.speed??rate;
  const frame=currentSample(run,time);
  const pose=focused && poseAt(schedules[focused.cab],run.initial[focused.cab],time,network);
  const visibleFocus=focused && time>=focused.start && time<=focused.end?focused:null;
  const surge=Math.max(...frame.surge);
  const ordered=run.zones.map((z,i)=>({...z,i,hub:z.nodes[0]}))
    .sort((a,b)=>frame.surge[b.i]-frame.surge[a.i] || frame.queue[b.i]-frame.queue[a.i] || frame.arrivals[b.i]-frame.arrivals[a.i]);
  useEffect(()=>{
    function tick() {
      const t=cursor?cursor.time+(performance.now()-cursor.since)*cursor.speed/1000:(Date.now()+offset-start)*rate/1000;
      setTime(Math.min(run.duration,Math.max(0,t)));
    }
    tick();
    const id=setInterval(tick,125);
    return ()=>clearInterval(id);
  },[cursor,run,offset,start]);
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  function seek(t:number,v=0) {
    if(v>0) setReplayRate(v);
    setTime(t);
    setCursor({time:t,speed:v,since:performance.now()});
  }
  function inspect(job:Job) {
    setFocus(job);setGps(false);setZone(-1);
    if(panelRef.current) panelRef.current.scrollTop=0;
    if(job.end<=time || job.start>time) seek(job.start,replayRate);
  }
  function change(pool:boolean,balance:boolean) {
    location.hash=urlFor({...run,pool,balance},Math.round(Date.now()+offset));
  }
  async function share() {
    const url=location.origin+"/"+urlFor(run,start);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current=window.setTimeout(()=>setCopied(false),3000);
    } catch {setManual(url);}
  }
  const active=run.jobs.filter(j=>j.start<=time).reverse();
  const journeys=active.filter(j=>j.riders.length);
  const ride=focused?.riders[0];
  const count=frame.requests;
  const demand=run.samples.map(s=>s.waiting);
  const max=Math.max(...demand,1);
  const peak=Math.max(...demand.slice(0,Math.floor(time/15)+1));
  const metric=(label:string,value:string|number,accent?:string)=><div><small>{label}</small><strong style={{color:accent}}>{value}</strong></div>;
  return <section className="rush" aria-label="Rush Hour simulation">
    <div className="rush-left">
      <div className="rush-strip">
        {metric("Requests",count)}
        {metric("Waiting",frame.waiting)}
        {metric("Matched",frame.active)}
        {metric("Completed",frame.done)}
        {metric("Max surge",surge.toFixed(1)+"×",tone(surge))}
      </div>
      <div className="rush-canvas">
        <RushMap run={run} schedules={schedules} time={time} speed={speed} frame={frame} heat={heat}
          inspect={inspect} focus={visibleFocus} gps={gps && !!visibleFocus} zone={zone}/>
        <div className="rush-over">
          {(zone!==-1 || focused) && <button onClick={()=>{setZone(-1);setFocus(null);setGps(false);}}>All zones</button>}
          <button aria-pressed={heat} onClick={()=>setHeat(!heat)}><Layers size={15}/> Demand</button>
        </div>
        <div className="rush-key">{gps && visibleFocus ?
          <><i className="raw"/> Raw GPS <i/> Matched · {Math.round(pose?.correction??0)} m</> :
          <><i className="solo"/> Solo <i/> Pool <i className="move"/> Moving to demand</>}</div>
      </div>
      <div className="rush-player">
        <div className="rush-controls">
          <button aria-label={speed?"Pause":"Play"} onClick={()=>seek(done?0:time,speed?0:replayRate)}>{speed?<Pause size={16}/>:<Play size={16}/>}</button>
          <button aria-label="Replay from start" onClick={()=>seek(0,replayRate)}><RotateCcw size={15}/></button>
          <strong>{stamp(time)} <small>/ {stamp(run.duration)}</small></strong>
          <select aria-label="Replay speed" value={speed||0} onChange={e=>seek(done?0:time,+e.target.value)}>
            <option value={0}>Paused</option>{[1,2,5,15,30,60,120].map(v=><option key={v} value={v}>{v}×</option>)}
          </select>
          <button className="rush-live" aria-pressed={!cursor} onClick={()=>{setReplayRate(rate);setCursor(null);}}><Radio size={14}/>{cursor?"Rejoin":"Live"}</button>
        </div>
        <div className="rush-chart">
          <svg viewBox="0 0 600 36" preserveAspectRatio="none" aria-hidden="true">
            <path d={"M0 36 "+demand.map((n,i)=>"L"+(600*i/(demand.length-1))+" "+(34-32*n/max)).join(" ")+" L600 36Z"} fill="#275c48" stroke="#69db9d" strokeWidth="1.5"/>
          </svg>
          <input type="range" min="0" max={run.duration} value={Math.round(time)} aria-label="Replay timeline" onChange={e=>seek(+e.target.value)}/>
        </div>
        <div className="rush-axis"><span>Waiting passengers · full run</span><span>Peak so far · {peak}</span></div>
      </div>
    </div>
    <aside className="rush-panel" ref={panelRef}>
      <div className="rush-row">
        <div><span className="rush-eyebrow">{area.label} · {run.center?"20 km":"sample"}</span><h1>Rush Hour</h1></div>
        <button title="Share the live clock. Replay controls are local." onClick={share}>{copied?<Check size={15}/>:<Share2 size={15}/>}{copied?"Link copied":"Share live"}</button>
      </div>
      <div className="rush-area">
        <button onClick={locate}>Use my location</button>
        {run.center ? <a href="#rush/delhi">Delhi sample</a> : <a href="#rush">Use pickup</a>}
      </div>
      {warning && <p role="status">{warning}</p>}
      {run.center && <small>Shared links include the approximate area.</small>}
      {manual && <input aria-label="Live link" readOnly value={manual} onFocus={e=>e.target.select()}/>}
      <p>{run.initial.length} cabs · {totalRequests} requests · {connection==="Synced"?"Clock synced":"Offline replay"}</p>
      {connection==="Offline" && <button onClick={retry}><CloudOff size={15}/> Reconnect</button>}
      {focused ? <div className="rush-detail">
        <button onClick={()=>{setFocus(null);setGps(false);}}><ArrowLeft size={15}/> Operations</button>
        <div className="rush-row"><h2>{cabLabel(focused.cab)}</h2>
          <span>{!ride?"Repositioning":focused.riders.length===2?"Shared ride":"Solo ride"}</span></div>
        <strong>{nodes[focused.from].name} → {ride?nodes[ride.from].name:nodes[focused.to].name}</strong>
        <p>{visibleFocus?eta(focused,time,frame,zoneAt,network)+" min to final stop":time>=focused.end?"Trip finished":"Upcoming"} · {stamp(focused.start)} – {stamp(focused.end)}</p>
        {focused.nearestPenalty>0 && <p className="rush-saved">Picked a faster cab · {focused.nearestPenalty}s saved versus nearest by distance</p>}
        {focused.riders.map(r=><div key={r.id} className="rush-rider">
          <div className="rush-row"><strong>Rider {r.id} → {nodes[r.to].name}</strong><b>₹{r.fare}</b></div>
          <p>{r.factor.toFixed(1)}× at match · {Math.round((r.pickup-r.requested)/60)} min wait</p>
          <p>Pickup {stamp(r.pickup)} · Drop {stamp(r.arrival)}</p>
          {focused.riders.length===2 && <p>25% pool discount · {Math.round(r.detour*100)}% extra time</p>}
        </div>)}
        <div className="rush-row">
          <button onClick={()=>seek(focused.start,replayRate)}><RotateCcw size={14}/> Replay trip</button>
          <button aria-pressed={gps} onClick={()=>{
            if(!gps) seek(visibleFocus?time:focused.start,replayRate);
            setGps(!gps);
          }}>GPS correction</button>
        </div>
        {gps && <p>Orange shows a noisy sample. The cab follows its nearest point on the assigned road. Playback is local.</p>}
      </div> : <>
        <div className="rush-mini">{metric("Pool riders",frame.pooled)}{metric("Relocations",frame.moves)}{metric("Idle cabs",frame.idle.reduce((a,b)=>a+b,0))}</div>
        <div className="rush-options">
          <button aria-pressed={run.pool} onClick={()=>change(!run.pool,run.balance)}><Users size={14}/> Pooling {run.pool?"on":"off"}</button>
          <button aria-pressed={run.balance} onClick={()=>change(run.pool,!run.balance)}>Reposition {run.balance?"on":"off"}</button>
        </div>
        <p>Changing a policy restarts the same requests.</p>
        <div className="rush-tabs">
          <button aria-pressed={panel==="zones"} onClick={()=>setPanel("zones")}>Demand zones</button>
          <button aria-pressed={panel==="rides"} onClick={()=>setPanel("rides")}>Trips · {journeys.length}</button>
        </div>
        {panel==="zones"?<>
          <p>H3 cells · last 2 min · surge capped at 2.5×</p>
          {ordered.slice(0,6).map(z=><button key={z.cell} className="rush-list" onClick={()=>setZone(zone===z.hub?-1:z.hub)} aria-pressed={zone===z.hub}>
            <span><strong>{nodes[z.hub].name}</strong><small>{frame.arrivals[z.i]} new · {frame.queue[z.i]} waiting · {frame.idle[z.i]} idle</small></span>
            <b style={{color:tone(frame.surge[z.i])}}>{frame.surge[z.i].toFixed(1)}×</b>
          </button>)}
        </>:<>
          <p>Choose a dispatch to inspect or replay it.</p>
          <div className="rush-jobs">{active.map(j=><button key={j.start+"-"+j.cab} className="rush-list" onClick={()=>inspect(j)}>
            <span><strong>{cabLabel(j.cab)} · {j.riders.length===2?"Pool":j.riders.length?"Solo":"Reposition"}</strong>
            <small>{nodes[j.riders[0]?.from??j.from].name} → {nodes[j.to].name}</small></span>
            {j.end<=time?<RotateCcw size={14}/>:<ArrowUpRight size={15}/>}
          </button>)}</div>
        </>}
        <button className="rush-restart" onClick={()=>change(run.pool,run.balance)}><Zap size={14}/> Start new run</button>
        <p>Server plan · {session.milliseconds} ms including cache lookup. Traffic and GPS noise are simulated. Tap a cab to inspect its ETA.</p>
      </>}
    </aside>
  </section>;
}
