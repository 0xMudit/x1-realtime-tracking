"use client";

import {useLayoutEffect, useRef} from "react";
import {useMap} from "react-leaflet";
import {polyline, type Point as Pixel} from "leaflet";
import {roadPose, type Point} from "@/shared/geo-client";
import {progress, type Snapshot} from "@/shared/journey";
import {actorPose,status,type Actor} from "@/shared/living-city";
import type {CityPlayback} from "./use-city";
import {canRequest} from "@/shared/city-fleet";
import {movingFleet,type FleetVehicle,type RoutedVehicle} from "./demo-fleet";

export type Selection=FleetVehicle & {heading:number};
export type Motion = {playback?:CityPlayback;inspect?:string;onInspect?:(id:string)=>void;choice?:Selection|null; choose?:(v:Selection)=>void; fleet:RoutedVehicle[]; epoch:number; trip:Snapshot|null; offset:number; pickup:Point};
type Sprite = {image:HTMLImageElement;angle:number;active:boolean};
const parked = new Set(["scheduled","unmatched","cancelled","complete"]);

// Leaflet rounds regular marker positions to pixels. Keep the fractional
// projection and draw at display cadence independently of React and polling.
export function RoadMarkers(props:Motion & {nearbyOnly?:boolean;onRidePosition?:(point:Point)=>void}) {
  const map=useMap();
  const state=useRef(props);
  useLayoutEffect(()=>{state.current=props;});
  useLayoutEffect(()=>{
    const pane=map.getPane("markerPane")!;
    const sprites=new Map<string,Sprite>();
    const preview=polyline([],{color:"#72d8f6",weight:3,opacity:.9,interactive:false,smoothFactor:0});
    let focus="",frame=0,zooming=false;
    let segment="",started=0;
    const hide=()=>{focus="";preview.remove();};
    const startZoom=()=>{zooming=true;};
    const endZoom=()=>{zooming=false;};
    map.on("zoomstart",startZoom).on("zoomend",endZoom);
    const resize=new ResizeObserver(()=>map.invalidateSize({animate:false}));
    resize.observe(map.getContainer());

    let last=0;
    function draw(at=0) {
      frame=requestAnimationFrame(draw);
      if(zooming || document.hidden || at-last<30) return;
      last=at;
      const {fleet,epoch,trip,offset,pickup,choice,choose,playback,inspect}=state.current;
      const actors=new Map(playback?.frame.actors.map(a=>[a.car.id,a]));
      const elapsed=playback?Math.max(0,Math.min(1+playback.rate*.21,(performance.now()-playback.stamp)*playback.rate/1000)):0;
      const free=(id:string,actor?:Actor)=>canRequest(id) && (!actor || (actor.phase==="free"&&!actor.stale));
      const now=Date.now();
      const project=(p:Point)=>map.project(p).subtract(map.getPixelOrigin());
      const taken:Pixel[]=[];
      const visible=new Set<string>();
      function paint(id:string,kind:string,label:string,point:Point,heading:number,active:boolean) {
        const xy=project(point);
        if (!active && taken.some(other=>other.distanceTo(xy)<33)) return;
        taken.push(xy);
        visible.add(id);
        let sprite=sprites.get(id);
        if(!sprite) {
          const image=document.createElement("img");
          image.className="leaflet-zoom-hide road-vehicle";
          image.src="/vehicles/"+kind+"-3d.webp";
          image.draggable=false;
          image.alt=kind+" · "+id;
          image.title=label;
          image.dataset.vehicle=id;
          const chooseDriver=()=>{
            const data=state.current;
            if(data.trip) return;
            const a=data.playback?.frame.actors.find(item=>item.car.id===id);
            if(!data.choose || !free(id,a)) {data.onInspect?.(id);return;}
            const driver=data.fleet.find(v=>v.id===id);
            if(!driver) return;
            hide();
            data.choose(a?actorPose(a):movingFleet([driver],Math.max(0,Date.now()-data.epoch)/1000)[0]);
          };
          image.onclick=e=>{e.stopPropagation();chooseDriver();};
          image.onkeydown=e=>{
            if(e.key==="Enter" || e.key===" "){e.preventDefault();chooseDriver();}
          };
          image.onpointerenter=()=>{
            const v=state.current.fleet.find(item=>item.id===id);
            if (!v || state.current.playback || state.current.choose || state.current.trip?.candidate.id===id) return;
            focus=id;
            preview.setLatLngs(v.road.points).addTo(map);
          };
          image.onpointerleave=hide;
          pane.appendChild(image);
          sprite={image,angle:heading,active};
          sprites.set(id,sprite);
        }
        const el=sprite.image;
        const actor=actors.get(id);
        const bookable=Boolean(choose && !trip && free(id,actor));
        const mode=active?"active":bookable?"available":actor?.stale?"offline":
          actor && actor.phase!=="free"?actor.phase:actor && canRequest(id)?"idle":choose?"busy":"normal";
        const interactive=bookable || Boolean(state.current.onInspect && !active);
        if(el.dataset.mode!==mode) {
          el.dataset.mode=mode;
          el.title=label+(bookable?" · Available · Select to book":actor?" · "+(actor.stale?"GPS lost":status[actor.phase]):"");
          el.setAttribute("aria-label",el.title);
          el.setAttribute("role",interactive?"button":"img");
          el.tabIndex=interactive?0:-1;
        }
        const delta=((heading-sprite.angle)%360+540)%360-180;
        sprite.angle=heading;
        if(sprite.active!==active || !el.style.height) {
          sprite.active=active;
          const height=kind==="bus"?38:kind==="bike"?26:30;
          el.style.height=(active?height*1.45:height)+"px";
          el.style.zIndex=active?"1200":"300";
          el.classList.toggle("booked",active);
        }
        // All four source images face north. Keep their centre on the road.
        const rot=Number(el.dataset.rotation??heading)+delta;
        el.dataset.rotation=String(rot);
        el.style.transform="translate3d("+xy.x+"px,"+xy.y+"px,0) translate(-50%,-50%) rotate("+rot+"deg)";
      }

      const selected=trip && !parked.has(trip.stage) ? trip : null;
      if (selected) {
        const {stage,candidate,kind,driver,since}=selected;
        const leg=stage==="ride" || stage==="checkout" ? selected.road:candidate.approach;
        const key=selected.id+":"+stage+":"+since;
        // Pin the animation clock once per leg. Network latency on a later
        // snapshot must never move the driver backwards.
        if (segment!==key) {segment=key;started=since-offset;}
        const fraction=stage==="offered"?0:stage==="arrived" || stage==="checkout"?1:
          progress(selected,now+since-started);
        const pose=roadPose(leg.points,fraction);
        if (stage==="ride") state.current.onRidePosition?.(pose.position);
        paint(candidate.id,kind,driver+" · "+candidate.id,pose.position,pose.heading,true);
      }
      if (!selected || selected.stage==="offered" || selected.stage==="assigned") {
        // Leave room for the person above the pickup coordinate as well as the pin.
        const pin=project(pickup);
        taken.push(pin,pin.subtract([0,24]));
      }
      if(choice && !trip) paint(choice.id,choice.type,choice.driver+" · "+choice.id,choice.position,choice.heading,true);
      const moving=playback && fleet.length?playback.frame.actors.map(a=>actorPose(a,elapsed)):movingFleet(fleet,Math.max(0,now-epoch)/1000);
      if(choose) moving.sort((a,b)=>Number(free(b.id,actors.get(b.id)))-Number(free(a.id,actors.get(a.id))));
      if(inspect) moving.sort((a,b)=>Number(b.id===inspect)-Number(a.id===inspect));
      for (const v of moving) {
        if(choice?.id===v.id && !trip) continue;
        if (state.current.nearbyOnly && map.distance(pickup,v.position)>2000) continue;
        if (selected?.candidate.id!==v.id) paint(v.id,v.type,v.driver+" · "+v.id,v.position,v.heading,inspect===v.id);
      }
      for (const [id,sprite] of sprites) if (!visible.has(id)) {
        sprite.image.remove();
        sprites.delete(id);
      }
      if (focus && (!visible.has(focus) || focus===selected?.candidate.id)) hide();
    }
    draw();
    return ()=>{
      cancelAnimationFrame(frame);
      resize.disconnect();
      map.off("zoomstart",startZoom).off("zoomend",endZoom);
      hide();
      for(const sprite of sprites.values()) sprite.image.remove();
    };
  },[map]);
  return null;
}
