"use client";

import {useEffect,useRef,useState} from "react";
import {LivingCity,type Frame,type Scenario,type Policy} from "@/shared/living-city";
import {labels,type Snapshot} from "@/shared/journey";
import type {RoutedVehicle} from "./demo-fleet";

export type CityPlayback={frame:Frame;stamp:number;rate:number};
export function useCity(fleet:RoutedVehicle[],ready:boolean,trip:Snapshot|null,choice?:string) {
  const sim=useRef<LivingCity|null>(null);
  const claims=useRef<string[]>([]);
  const previous=useRef("");
  const [live,setLive]=useState<CityPlayback>();
  const [speed,setSpeed]=useState(1);
  const [mode,setMode]=useState<Scenario>("auto");
  const [policy,setPolicy]=useState<Policy>("eta");
  const [history,setHistory]=useState<Frame[]>([]);
  const [past,setPast]=useState<Frame|null>(null);
  const [inspect,setInspect]=useState("");
  const [open,setOpen]=useState(false);
  const stage=trip?.stage,driver=trip?.candidate.id;
  // Keep the guest shortlist exclusive through an offer or scheduled pickup.
  useEffect(()=>{
    const pending=stage==="offered" || stage==="scheduled";
    const closed=stage==="cancelled" || stage==="complete" || stage==="unmatched";
    claims.current=driver && !closed ? pending && claims.current.includes(driver)?claims.current:[driver] :
      choice?[choice]:[];
    sim.current?.reconcile(claims.current);
    const key=[trip?.id,stage,driver,trip?.rating,trip?.payment?.status].join("/");
    if(stage && driver && previous.current!==key) {
      const text=trip?.rating?"Rated "+trip.rating+" stars":trip?.payment?.status==="refunded"?"Refunded":
        stage==="complete"?"Sandbox paid ₹"+trip?.fare:labels[stage];
      sim.current?.guest(text,driver);
    }
    previous.current=key;
  },[choice,driver,stage,trip?.id,trip?.rating,trip?.fare,trip?.payment?.status]);

  useEffect(()=>{
    if(!ready || !fleet.length) return;
    const city=new LivingCity(fleet,claims.current);
    sim.current=city;
    city.advance(145);
    const init=window.setTimeout(()=>{
      setHistory([city.snapshot()]);setPast(null);setInspect("");setOpen(false);
      setMode("auto");setPolicy("eta");
    },0);
    return ()=>{window.clearTimeout(init);sim.current=null;};
  },[fleet,ready]);

  useEffect(()=>{
    const engine=sim.current;
    if(!ready || !engine) return;
    let last=performance.now(),fraction=0,checkpoint=engine.time;
    const tick=()=>{
      const now=performance.now();
      const elapsed=Math.min(.5,(now-last)/1000);
      last=now;
      if(document.hidden) return;
      fraction+=speed*elapsed;
      const steps=Math.floor(fraction);
      fraction-=steps;
      engine.advance(steps);
      const frame=engine.snapshot();
      setLive({frame,stamp:now-fraction*1000/(speed||1),rate:speed});
      if(engine.time-checkpoint>=5) {
        checkpoint=engine.time;
        setHistory(old=>[...old.filter(s=>engine.time-s.time<=300),frame]);
      }
    };
    const start=window.setTimeout(tick,0);
    const timer=window.setInterval(tick,200);
    return ()=>{clearInterval(timer);clearTimeout(start);};
  },[fleet,ready,speed]);

  function hold(ids:string[]){
    if(sim.current && !sim.current.claim(ids)) return false;
    claims.current=ids;
    sim.current?.reconcile(ids);
    return true;
  }
  function release(){
    claims.current=[];
    sim.current?.reconcile([]);
  }
  function follow(id:string) {setInspect(id);setOpen(true);}
  function close(){setOpen(false);setInspect("");setPast(null);}
  return {
    live:ready?live:undefined,playback:ready?(past?{frame:past,stamp:0,rate:0}:live):undefined,
    open,inspect,follow,close,hold,release,history,past,setPast,speed,setSpeed,mode,policy,
    scenario:(s:Scenario)=>{sim.current?.change(s);setMode(s);},
    dispatch:(p:Policy)=>{if(sim.current)sim.current.policy=p;setPolicy(p);},
  };
}
export type CityControls=ReturnType<typeof useCity>;
