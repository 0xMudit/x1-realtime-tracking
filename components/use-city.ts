"use client";

import {useEffect,useRef,useState} from "react";
import {LivingCity,type Frame,type Scenario,type Policy} from "@/shared/living-city";
import {labels,type Snapshot} from "@/shared/journey";
import {district,cityAge} from "@/shared/district";
import type {Point} from "@/shared/geo-client";
import type {RoutedVehicle} from "./demo-fleet";

export type CityPlayback={frame:Frame;stamp:number;rate:number};
export function useCity(fleet:RoutedVehicle[],ready:boolean,trip:Snapshot|null,pickup:Point,choice?:string) {
  const sim=useRef<LivingCity|null>(null);
  const claims=useRef<string[]>([]);
  const cell=district(pickup);
  const [board,setBoard]=useState<{cell:string;held:string[];offset:number}>();
  const others=useRef<string[]>([]);
  const drift=useRef(0);
  const remote=board?.cell===cell?board.held:[];
  useEffect(()=>{
    if(!ready)return;
    let stopped=false,timer:number;
    async function poll(){
      if(!document.hidden)try{
        const response=await fetch("/api/city?cell="+cell,{cache:"no-store",signal:AbortSignal.timeout(5000)});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!stopped){
          drift.current=data.time-Date.now();
          others.current=data.held;
          sim.current?.reconcile([...claims.current,...others.current]);
          setBoard({cell,held:data.held,offset:drift.current});
        }
      }catch{if(!stopped)setBoard(undefined);}
      if(!stopped)timer=window.setTimeout(poll,6000);
    }
    others.current=[];
    void poll();
    return ()=>{stopped=true;clearTimeout(timer);};
  },[cell,ready,trip?.stage]);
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
    sim.current?.reconcile([...claims.current,...others.current]);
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
    city.advance(cityAge(Date.now()+drift.current));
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
      // A visitor can pause or accelerate their own scenario without changing the room.
      fraction+=speed*elapsed;
      if(speed===1 && mode==="auto" && policy==="eta"){
        const behind=cityAge(Date.now()+drift.current)-engine.time;
        if(behind>1 && behind<1800)fraction=Math.max(fraction,behind);
      }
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
  },[fleet,ready,speed,mode,policy]);

  function hold(ids:string[]){
    if(ids.some(id=>remote.includes(id)) || (sim.current && !sim.current.claim(ids))) return false;
    claims.current=ids;
    sim.current?.reconcile([...ids,...others.current]);
    return true;
  }
  function release(){
    claims.current=[];
    sim.current?.reconcile(others.current);
  }
  function follow(id:string) {setInspect(id);setOpen(true);}
  function close(){setOpen(false);setInspect("");setPast(null);}
  const current=ready && live?{...live,frame:{...live.frame,actors:live.frame.actors.map(a=>
    remote.includes(a.car.id) && a.car.id!==driver?{...a,phase:"held" as const,mps:0}:a)}}:undefined;
  return {
    connected:board?.cell===cell,remote,
    live:current,playback:ready?(past?{frame:past,stamp:0,rate:0}:current):undefined,
    open,inspect,follow,close,hold,release,history,past,setPast,speed,setSpeed,mode,policy,
    scenario:(s:Scenario)=>{sim.current?.change(s);setMode(s);},
    dispatch:(p:Policy)=>{if(sim.current)sim.current.policy=p;setPolicy(p);},
  };
}
export type CityControls=ReturnType<typeof useCity>;
