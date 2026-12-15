"use client";
import {useEffect,useRef,useState} from "react";
import {district} from "@/shared/district";
import {unpackFleet,type Layout,type SharedFrame} from "@/shared/city-room";
import type {Point} from "@/shared/geo-client";
import type {Scenario} from "@/shared/living-city";

export type RoomSnapshot=SharedFrame & {fleet:ReturnType<typeof unpackFleet>;time:number;offset:number;cell:string};
export function useRoom(point:Point,enabled:boolean,retry:number){
  const cell=district(point);
  const [snapshot,setSnapshot]=useState<RoomSnapshot>();
  const [offline,setOffline]=useState("");
  const publish=useRef<((s:Scenario)=>void)|null>(null);
  useEffect(()=>{
    if(!enabled)return;
    let active=true,latest:RoomSnapshot|undefined,timer:number,serial=0;
    async function fetchRoom(mode?:Scenario){
      if(document.hidden && !mode)return;
      const ticket=++serial;
      clearTimeout(timer);
      try{
        const params=new URLSearchParams({cell,layout:latest?.layoutId??""});
        if(mode)params.set("scenario",mode);
        const response=await fetch("/api/city/world?"+params,{
          method:mode?"POST":"GET",headers:mode?{"Content-Type":"application/json"}:{},
          signal:AbortSignal.timeout(45000),cache:"no-store"
        });
        if(!response.ok)throw Error();
        const data:SharedFrame & {layout?:Layout;time:number}=await response.json();
        if(!active || ticket!==serial)return;
        const fleet=data.layout?unpackFleet(data.layout):latest?.fleet;
        if(!fleet)throw Error();
        latest={...data,cell,fleet,offset:data.time-Date.now()};
        setOffline("");setSnapshot(latest);
      }catch{if(active && ticket===serial)setOffline(cell);}
      finally{if(active && ticket===serial)timer=window.setTimeout(()=>void fetchRoom(),10000);}
    }
    function resume(){if(!document.hidden)void fetchRoom();}
    publish.current=mode=>void fetchRoom(mode);
    document.addEventListener("visibilitychange",resume);
    void fetchRoom();
    return ()=>{active=false;clearTimeout(timer);publish.current=null;document.removeEventListener("visibilitychange",resume);};
  },[cell,enabled,retry]);
  return {snapshot:enabled && snapshot?.cell===cell?snapshot:undefined,offline:offline===cell,
    change:(mode:Scenario)=>publish.current?.(mode)};
}
