"use client";

import type {useRoom} from "./use-room";
import {useEffect,useRef,useState} from "react";
import {LivingCity,type Frame,type Scenario,type Policy} from "@/shared/living-city";
import {labels,type Snapshot} from "@/shared/journey";
import {district,cityAge} from "@/shared/district";
import type {Point} from "@/shared/geo-client";
import type {RoutedVehicle} from "./demo-fleet";

export type CityPlayback={frame:Frame;stamp:number;rate:number};
export function useCity(fleet:RoutedVehicle[],ready:boolean,trip:Snapshot|null,pickup:Point,room:ReturnType<typeof useRoom>,choice?:string) {
  const sim=useRef<LivingCity|null>(null);
  const claims=useRef<string[]>([]);
  const cell=district(pickup);
  const [board,setBoard]=useState<{cell:string;held:string[];transport:"stream"|"polling"}>();
  const others=useRef<string[]>([]);
  const drift=useRef(0);
  const remote=board?.cell===cell?board.held:[];
  useEffect(()=>{
    if(!ready)return;
    const url="/api/city?cell="+cell;
    let stream:EventSource|undefined,timer:number,generation=0;
    function reset(){
      generation++;
      stream?.close();
      clearTimeout(timer);
    }
    function update(data:{time:number;held:string[]},transport:"stream"|"polling"){
      drift.current=data.time-Date.now();
      others.current=data.held;
      sim.current?.reconcile([...claims.current,...data.held]);
      setBoard({cell,held:data.held,transport});
    }
    async function poll(attempt:number){
      const current=generation;
      try{
        const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(5000)});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(current===generation)update(data,"polling");
      }catch{if(current===generation)setBoard(undefined);}
      if(current===generation)timer=window.setTimeout(()=>{
        if(attempt>=4)connect();
        else void poll(attempt+1);
      },6000);
    }
    function connect(){
      reset();
      if(document.hidden)return;
      if(!window.EventSource){void poll(0);return;}
      const current=generation;
      const source=new EventSource(url+"&stream=1");
      stream=source;
      function fallback(){
        if(current!==generation)return;
        reset();
        void poll(0);
      }
      source.onmessage=e=>{
        if(current!==generation)return;
        clearTimeout(timer);
        update(JSON.parse(e.data),"stream");
        timer=window.setTimeout(fallback,12000);
      };
      source.addEventListener("renew",()=>{if(current===generation)connect();});
      source.onerror=fallback;
      timer=window.setTimeout(fallback,10000);
    }
    others.current=[];
    connect();
    document.addEventListener("visibilitychange",connect);
    return ()=>{reset();document.removeEventListener("visibilitychange",connect);};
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
    const closed=stage==="cancelled" || stage==="complete" || stage==="checkout" || stage==="unmatched";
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
    if(!room.snapshot)city.advance(cityAge(Date.now()+drift.current));
    const init=window.setTimeout(()=>{
      setHistory([city.snapshot()]);setPast(null);setInspect("");setOpen(false);
      setMode("auto");setPolicy("eta");
    },0);
    return ()=>{window.clearTimeout(init);sim.current=null;};
  // A new fleet always has a new layout. Periodic checkpoints should
  // preserve panel state and replay history.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[fleet,ready]);
  const shared=room.snapshot;
  const sync=!!shared && speed===1 && policy==="eta";
  const origin=useRef(0);
  useEffect(()=>{
    if(!sync || !shared || !ready)return;
    const restored=LivingCity.restore(fleet,shared.state);
    origin.current=shared.at-restored.time*1000-shared.offset;
    restored.advance(Math.max(0,Math.floor((Date.now()+shared.offset-shared.at)/1000)));
    restored.reconcile([...claims.current,...others.current]);
    sim.current=restored;
    const init=window.setTimeout(()=>setMode(restored.mode),0);
    return ()=>clearTimeout(init);
  },[shared,sync,ready,fleet]);

  useEffect(()=>{
    let engine=sim.current;
    if(!ready || !engine) return;
    let last=performance.now(),fraction=0,checkpoint=engine.time;
    const tick=()=>{
      if(sim.current && sim.current!==engine){engine=sim.current;fraction=0;}
      if(!engine)return;
      const now=performance.now();
      const elapsed=Math.min(.5,(now-last)/1000);
      last=now;
      if(document.hidden) return;
      // A visitor can pause or accelerate their own scenario without changing the room.
      fraction+=speed*elapsed;
      if(sync){
        fraction=Math.max(0,(Date.now()-origin.current)/1000-engine.time);
      }else if(speed===1 && mode==="auto" && policy==="eta"){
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
  },[fleet,ready,speed,mode,policy,sync]);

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
    synced:sync && !room.offline,connected:board?.cell===cell,transport:board?.transport,remote,
    live:current,playback:ready?(past?{frame:past,stamp:0,rate:0}:current):undefined,
    open,inspect,follow,close,hold,release,history,past,setPast,speed,setSpeed,mode,policy,
    scenario:(s:Scenario)=>{if(sync)room.change(s);else sim.current?.change(s);setMode(s);},
    dispatch:(p:Policy)=>{if(sim.current)sim.current.policy=p;setPolicy(p);},
  };
}
export type CityControls=ReturnType<typeof useCity>;
