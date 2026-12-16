"use client";

import Link from "next/link";
import {useEffect,useState} from "react";
import {Activity,ArrowLeft,Pause,Play,RotateCcw,Minus,Plus} from "lucide-react";
import {buildTour,chapters,nodes,links,pickup,drop} from "@/shared/tour";
import {roadPose,type Point} from "@/shared/geo-client";
import "../room.css";

const xy=([lat,lon]:Point)=>[350+(lon-77.218)*8200,225-(lat-28.631)*9350];
const line=(points:Point[])=>points.map(p=>xy(p).join(",")).join(" ");
const roads=links.map(l=>line(l.points));
const move=(p:Point)=>"translate("+xy(p).join(" ")+")";
const clock=(s:number)=>Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0");
type Run=ReturnType<typeof buildTour>;

function TourMap({run,time}:{run:Run;time:number}){
  const route=time>=53?run.alternative:run.original;
  const position=time<43?roadPose(run.winner.points,Math.max(0,time-31)/12):
    roadPose(run.alternative.points,Math.max(0,time-53)/15);
  return <svg className="network" viewBox="0 0 700 470" role="img" aria-label="Delhi dispatch on cached road geometry">
    <defs><pattern id="blocks" width="21" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(17)">
      <rect width="20" height="27" rx="2" fill="#192420"/></pattern></defs>
    <rect width="700" height="470" fill="url(#blocks)"/>
    {roads.map((r,i)=><polyline key={i} points={r} fill="none" stroke="#42534e" strokeWidth="3"/>)}
    {time>=20 && time<43 && run.boundaries.map((points,i)=><polygon key={i} points={line(points)} stroke="#54dfa8" fill="#3bf898" fillOpacity=".06" opacity=".57"/>)}
    {time>=20 && time<43 && run.candidates.map(c=><polyline key={c.id} points={line(c.points)} stroke={c.id===run.winner.id && time>=31?"#a6ffcc":"#659ada"} fill="none" strokeWidth="3"/>)}
    {time>=10 && <polyline points={line(route.points)} fill="none" stroke="#42e691" strokeWidth="6" strokeLinejoin="round"/>}
    {time>=43 && <polyline points={line(run.blocked.points)} fill="none" stroke="#f57263" strokeDasharray="9 5" strokeWidth="5"/>}
    {links.filter((_,i)=>i%4===0).map((edge,i)=>{
      const v=roadPose(edge.points,(i*.53+time/95)%1);
      return <image key={i} href="/vehicles/cab-3d.webp" x="-10" y="-15" width="20" height="30" opacity=".74" transform={move(v.position)+" rotate("+v.heading+")"}/>;
    })}
    {time>=20 && time<43 && run.candidates.filter(c=>time<31||c.id!==run.winner.id).map(c=>
      <circle key={c.id} transform={move(nodes[c.id].point)} r="7" stroke="#e8f6ff" fill="#6795d5"/>)}
    {[pickup,drop,2,5,14].map(i=><g key={i} transform={move(nodes[i].point)}>
      <circle r={i===drop||i===pickup?7:4} fill={i===drop?"#ff8371":"#a4fad2"} stroke="#0c271e" strokeWidth="2"/>
      <text y="-15" fill="white" stroke="#111d18" strokeWidth="5" paintOrder="stroke" fontWeight="600" fontSize="16" textAnchor="middle">{nodes[i].name}</text>
    </g>)}
    {time>=31 && <g transform={move(position.position)}><circle r="20" fill="#63ffa24d" stroke="#8af5ae"/>
      <image href="/vehicles/cab-3d.webp" x="-14" y="-23" width="28" height="46" transform={"rotate("+position.heading+")"}/></g>}
  </svg>;
}

export default function Tour(){
  const [run,setRun]=useState<Run>();
  const [time,setTime]=useState(0);
  const [play,setPlay]=useState(true);
  const [speed,setSpeed]=useState(2);
  useEffect(()=>{const id=setTimeout(()=>setRun(buildTour()),0);return ()=>clearTimeout(id);},[]);
  const running=play && !!run && time<90;
  useEffect(()=>{
    if(!running)return;
    let last=performance.now();
    const id=setInterval(()=>{
      const now=performance.now(),delta=(now-last)/1000;
      last=now;
      if(!document.hidden)setTime(t=>Math.min(90,t+delta*speed));
    },80);
    return ()=>clearInterval(id);
  },[running,speed]);
  const chapter=chapters.filter(([start])=>time>=start).length-1;
  function restart(){setRun(buildTour());setTime(0);setPlay(true);}
  return <main className="room"><div className="room-inner">
    <header><Link href="/"><ArrowLeft/> Ride demo</Link><a href="/engineering">Control room <Activity/></a></header>
    <div className="eyeline">X1 IN ACTION / DELHI · GUIDED SIMULATION</div>
    <h1>One ride, fourteen decisions</h1>
    {run && <div className="tray tour-grid">
      <div><TourMap run={run} time={time}/>
        <div className="tour-controls">
          <button aria-label={running?"Pause":"Play"} onClick={()=>time>=90?restart():setPlay(!play)}>{running?<Pause/>:<Play/>}</button>
          <div role="group" className="tour-speed" aria-label="Playback speed">
            <button aria-label="Decrease speed" disabled={speed<=.5} onClick={()=>setSpeed(s=>Math.max(.5,s/2))}><Minus/></button>
            <span aria-live="polite">{speed}×</span>
            <button aria-label="Increase speed" disabled={speed>=8} onClick={()=>setSpeed(s=>Math.min(8,s*2))}><Plus/></button>
          </div>
          <input type="range" min={0} max={90} step={.1} aria-label="Tour position" value={time} onChange={e=>setTime(+e.target.value)}/>
          <small>{clock(time)} / 1:30</small><button onClick={restart} aria-label="Restart"><RotateCcw/></button>
        </div><small>Road geometry © OpenStreetMap contributors · synthetic dispatch</small>
      </div>
      <div aria-live="polite"><b className="eyeline">STEP {chapter+1} / {chapters.length}</b><h2>{chapters[chapter][1]}</h2>
        <p>{run.trace[chapter]}</p>
        <div className="steps">{chapters.map(([t,name],i)=><button key={name} aria-current={chapter===i} onClick={()=>setTime(t)}>{name}<span>{clock(t)}</span></button>)}</div>
      </div>
    </div>}
    {run && chapter===chapters.length-1 && <div className="tray"><h2>Event timeline · local replay</h2>
      {run.trace.map((s,i)=><p key={s}>{clock(chapters[i][0])} · {s}</p>)}
      <div className="stats">{["Quote route","H3 search","Ranking","Reroute","Approval","Retry"].map((k,i)=><div key={k}><small>{k}</small><strong>{run.timings[i].toFixed(2)} ms</strong></div>)}</div>
    </div>}
  </div></main>;
}
