"use client";

import {useState} from "react";
import {Activity, ArrowRight, ChevronLeft, MapPin, Users, X} from "lucide-react";
import {riderName,scenarios,status,type CityEvent,type Scenario} from "@/shared/living-city";
import {canRequest} from "@/shared/city-fleet";
import type {CityControls} from "./use-city";

const time=(t:number)=>Math.floor(t/60)+":"+String(t%60).padStart(2,"0");
const money=new Intl.NumberFormat("en-IN");
const eventColors:Record<CityEvent["kind"],string>={
  pickup:"#6abaff",drop:"#fbc66b",match:"#6abaff",cancel:"#ff917c",request:"#b8bfc5",
  payment:"#69ecad",system:"#d0b3ff",rating:"#efcc68",guest:"#fff",
};
export function Pulse({lab,onOpen}:{lab:CityControls;onOpen:()=>void}){
  const frame=lab.playback?.frame;
  if(!frame || lab.open) return null;
  // Keep the current headline legible even when a burst creates several events.
  const e=frame.events.find(event=>event.kind!=="rating" && event.at<=Math.floor(frame.time/20)*20);
  return <button className="city-pulse" onClick={onOpen} aria-label="Open Living City">
    <span className="pulse-icon"><Activity size={19}/></span>
    <span className="pulse-copy"><strong>Living City <span>{frame.onboard} riding · {lab.speed}×</span></strong>
      <small>{e?[e.vehicle,e.text].filter(Boolean).join(" · "):scenarios[frame.scenario]}</small>
    </span><ArrowRight size={16}/>
  </button>;
}

export function CityConsole({lab}:{lab:CityControls}) {
  const [tab,setTab]=useState<"Activity"|"Scenarios"|"Replay"|"Outlook">("Activity");
  const frame=lab.playback?.frame;
  if(!frame) return null;
  const focus=frame.actors.find(a=>a.car.id===lab.inspect);
  const events=frame.events.filter(e=>!focus || e.vehicle===focus.car.id);
  const available=frame.actors.filter(a=>a.phase==="free" && !a.stale && canRequest(a.car.id)).length;
  const used=frame.actors.filter(a=>a.riders.length || a.phase==="held").length;
  const stats=[
    ["Waiting",frame.waiting.reduce((n,w)=>n+w.count,0)],["On board",frame.onboard],["Completed",frame.completed],
    ["Available",available],["Utilization",Math.round(used*100/frame.actors.length)+"%"],
    ["Avg. wait",frame.boarded?Math.round(frame.waitSeconds/frame.boarded)+"s":"—"],
  ];
  return <section className="city-console" aria-label="Living City controls">
    <div className="city-head">
      <div><span className="city-tag"><span className="status-dot"/> {lab.past?"REPLAY":"SIMULATION"} · {time(frame.time)}</span>
        <h2>Living City</h2></div>
      <button aria-label="Return to booking" onClick={lab.close}><X size={18}/></button>
    </div>
    <p>{frame.night?"Night":"Day"} · 100 passengers · {frame.actors.length} vehicles</p>
    {focus ? <div className="city-focus">
      <button onClick={()=>lab.follow("")}><ChevronLeft size={15}/> All activity</button>
      <h3>{focus.car.id} · {focus.stale?"GPS lost":status[focus.phase]}</h3>
      <p>{focus.car.driver} · {focus.car.type}</p>
      {focus.riders.length>0 && <>
        <span><Users size={14}/>{focus.riders.map(riderName).join(", ")}</span>
        <p>₹{focus.fare} per seat · {(focus.left/1000).toFixed(2)} km left on leg</p>
      </>}
      <p>{focus.ev?"EV battery":"Fuel"} · {Math.round(focus.energy)}% {focus.reason || (focus.movingTo?" · repositioning":"")}</p>
      <p>Fares ₹{focus.gross} · energy ₹{focus.cost.toFixed(1)} · net ₹{(focus.gross-focus.cost).toFixed(1)}</p>
      <small>Following this vehicle on the map</small>
    </div> : <>
      <div className="city-key"><span>Available</span><span>Pickup</span><span>Riding</span><span>Checkout</span></div>
      <div className="city-grid">{stats.map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
      <div className="city-money"><span>Sandbox fares</span><strong>₹{money.format(frame.earned)}</strong></div>
      <div className="city-tabs">{(["Activity","Scenarios","Outlook","Replay"] as const).map(v=>
        <button key={v} aria-pressed={tab===v} onClick={()=>setTab(v)}>{v}</button>)}</div>
    </>}
    {!focus && tab==="Outlook" && <>
      <h3>Pickup ETA accuracy</h3>
      {frame.lastPickup ? <>
        <div className="city-money"><span>{frame.lastPickup.driver} · last pickup</span>
          <strong>{frame.lastPickup.predicted}s predicted · {frame.lastPickup.actual}s actual</strong></div>
        <p>Mean absolute error {(frame.pickupError/frame.pickupSamples).toFixed(1)}s across {frame.pickupSamples} simulated pickups. Excludes visitor rides and cancelled matches.</p>
      </> : <p>Waiting for the first simulated pickup.</p>}
      <h3>Next 15 minutes</h3><p>Recent requests weighted toward the last minute. Zones are road sectors. Surge estimates include weather.</p>
      {frame.forecast.slice(0,6).map(f=><div key={f.zone} className="city-money"><span>{f.zone} · {f.expected} riders · {f.supply} idle</span><strong>{f.factor.toFixed(2)}×</strong></div>)}
      <h3>Driver earnings · this run</h3>
      <p>Net after modeled energy costs · ₹1.50/km electric or ₹5/km fuel. Select a driver to inspect.</p>
      {frame.actors.slice().sort((a,b)=>b.gross-a.gross).map(a=><button className="city-event" key={a.car.id} onClick={()=>lab.follow(a.car.id)}>
        <i style={{background:a.ev?"#56dfa0":"#ffc763"}}/><span>{a.car.id} · {a.reason??(a.movingTo?"Repositioning":status[a.phase])}
        <small>{a.ev?"EV":"Fuel"} {Math.round(a.energy)}% · ₹{a.gross} gross · ₹{a.cost.toFixed(1)} cost</small></span>
        <strong>₹{(a.gross-a.cost).toFixed(1)}</strong></button>)}
    </>}
    {!focus && tab==="Scenarios" && <>
      <h3>Simulate a disruption</h3>
      <p>{lab.synced?"Changes apply to visitors in this pickup zone.":"Changes apply to your local simulation."} Your trip keeps its clock and fare.</p>
      <div className="scenario-list">{(Object.keys(scenarios) as Scenario[]).map(name=>
        <button key={name} disabled={!!lab.past} aria-pressed={lab.mode===name} onClick={()=>lab.scenario(name)}>{scenarios[name]}</button>)}</div>
      <h3>Match by</h3>
      <div className="city-tabs">
        <button disabled={!!lab.past} aria-pressed={lab.policy==="eta"} onClick={()=>lab.dispatch("eta")}>Road ETA</button>
        <button disabled={!!lab.past} aria-pressed={lab.policy==="nearest"} onClick={()=>lab.dispatch("nearest")}>Air distance</button>
      </div>
      <p>{frame.matches} matches · {time(frame.secondsSaved)} estimated pickup time saved against the closest driver on each loop.</p>
      <p>{frame.cancelled} cancellations · {frame.declined} declines · {frame.retries} recovered payments.</p>
    </>}
    {!focus && tab==="Replay" && <>
      <h3>City clock</h3>
      <div className="scenario-list">{[1,5,10,30,60].map(rate=>
        <button key={rate} aria-pressed={lab.speed===rate} onClick={()=>{lab.setPast(null);lab.setSpeed(rate);}}>{rate}×</button>)}</div>
      <h3>Last five simulated minutes</h3>
      <input type="range" aria-label="City history" min={0} max={Math.max(0,lab.history.length-1)}
        value={lab.past?Math.max(0,lab.history.indexOf(lab.past)):Math.max(0,lab.history.length-1)}
        onChange={e=>lab.setPast(lab.history[+e.target.value]??null)}/>
      <p>{lab.past?"Snapshot at "+time(frame.time):"Live at "+time(frame.time)} · {lab.history.length} snapshots</p>
      <button className="city-return" onClick={()=>lab.setPast(null)}>Return to live</button>
    </>}
    {(focus || tab==="Activity" || tab==="Replay") && <>
      <div className="city-section"><strong>{scenarios[frame.scenario]}</strong><small>{lab.past?"Replay":lab.speed+"× speed"}</small></div>
      {!events.length && <p>No recent events for this vehicle.</p>}
      {events.map(e=><button key={e.seq} className="city-event" disabled={!e.vehicle || !!focus} onClick={()=>e.vehicle && lab.follow(e.vehicle)}>
        <i style={{background:eventColors[e.kind]}}/>
        <span><strong>{e.text}</strong><small>{[e.vehicle,e.rider!==undefined?riderName(e.rider):e.kind==="guest"?"Your ride":"City"].filter(Boolean).join(" · ")}</small></span>
        <small>{time(e.at)}</small>{e.vehicle && !focus && <MapPin size={13}/>}
      </button>)}
    </>}
    <p>{lab.connected?"Shared pickup zone · "+lab.remote.length+" reserved · "+lab.transport:"Connecting to shared inventory…"} · {lab.synced?"Synchronized city":"Local playback"}</p>
  </section>;
}
