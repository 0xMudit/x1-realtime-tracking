"use client";

import {useLayoutEffect,useMemo,useRef} from "react";
import {divIcon,marker,latLngBounds,type Marker as CabMarker} from "leaflet";
import {MapContainer,TileLayer,Polygon,Polyline,Tooltip,CircleMarker,Marker,useMap} from "react-leaflet";
import {networkOf,poseAt} from "@/shared/rush-motion";
import {cabLabel, type Job,type Run,type Sample} from "@/shared/rush";

type Props = {
  run:Run; frame:Sample; schedules:Job[][]; time:number; speed:number;
  focus:Job|null; inspect:(job:Job)=>void; heat:boolean; gps:boolean; zone:number;
};

const tones=["#38d6aa","#ffc252","#ff674f"];
export function tone(n:number) {return tones[n>=1.8?2:n>=1.3?1:0];}

function Vehicles(props:Props) {
  const map=useMap();
  const live=useRef(props);
  const stamp=useRef(0);
  useLayoutEffect(()=>{
    if(live.current.time!==props.time || live.current.speed!==props.speed) stamp.current=performance.now();
    live.current=props;
  });
  useLayoutEffect(()=>{
    const vehicles=new Map<number,CabMarker>();
    let handle=0,lastPaint=0;
    stamp.current=performance.now();
    function paint(now:number) {
      handle=requestAnimationFrame(paint);
      if(document.hidden || now-lastPaint<32) return;
      lastPaint=now;
      const {schedules,run,focus,time,speed}=live.current;
      const t=Math.min(run.duration,time+Math.max(0,now-stamp.current)*speed/1000);
      const visible=new Set<number>();
      const taken:ReturnType<typeof map.latLngToLayerPoint>[]=[];
      // Give the inspected cab first choice of screen space at intersections.
      const order=run.initial.map((_,i)=>i);
      if(focus) order.unshift(...order.splice(focus.cab,1));
      for(const id of order) {
        const pose=poseAt(schedules[id],run.initial[id],t,networkOf(run));
        const selected=focus?.cab===id;
        if(!pose.job && !selected) continue;
        const xy=map.latLngToLayerPoint(pose.position);
        if(taken.some(p=>p.distanceTo(xy)<19)) continue;
        taken.push(xy);
        visible.add(id);
        let vehicle=vehicles.get(id);
        if(!vehicle) {
          vehicle=marker(pose.position,{
            icon:divIcon({className:"rush-cab",iconSize:[24,30],html:'<img alt="" draggable="false" src="/vehicles/cab-3d.webp"/>'}),
            title:cabLabel(id),keyboard:true,
          }).addTo(map);
          vehicle.on("click",()=>{
            const state=live.current;
            const job=state.schedules[id].find(j=>j.start<=state.time && j.end>state.time);
            if(job) state.inspect(job);
          });
          vehicles.set(id,vehicle);
        }
        vehicle.setLatLng(pose.position);
        const image=vehicle.getElement()?.firstElementChild as HTMLElement|undefined;
        if(image) {
          image.style.transform="rotate("+pose.heading+"deg)";
          image.dataset.mode=selected?"selected":!pose.job?.riders.length?"move":pose.job.riders.length>1?"pool":"solo";
        }
        vehicle.setZIndexOffset(selected?1200:1);
      }
      for(const [id,vehicle] of vehicles) if(!visible.has(id)) {vehicle.remove();vehicles.delete(id);}
    }
    handle=requestAnimationFrame(paint);
    return ()=>{cancelAnimationFrame(handle);vehicles.forEach(v=>v.remove());};
  },[map]);
  return null;
}

function Viewport({focus,gps,zone,run}:Pick<Props,"focus"|"gps"|"zone"|"run">) {
  const {nodes,links}=networkOf(run);
  const map=useMap();
  useLayoutEffect(()=>{
    function fit(){
      map.invalidateSize({animate:false});
      if(focus && gps) return;
      const box=focus?latLngBounds(focus.steps.flatMap(s=>links[s.edge].points)):latLngBounds(nodes.map(n=>n.point));
      if(zone!==-1 && !focus) map.setView(nodes[zone].point,14,{animate:false});
      else map.fitBounds(box,{padding:[26,42],animate:false,maxZoom:15});
    }
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return ()=>observer.disconnect();
  },[map,focus,gps,zone,nodes,links]);
  return null;
}
function GpsView({location}:{location:[number,number]}) {
  const map=useMap();
  useLayoutEffect(()=>{
    map.setView(location,17,{animate:false});
  },[map,location]);
  return null;
}

export default function RushMap(props:Props) {
  const {run,frame,focus,schedules,heat,gps,time}=props;
  const network=networkOf(run);
  const {nodes}=network;
  const bounds=useMemo(()=>latLngBounds(networkOf(run).nodes.map(n=>n.point)),[run]);
  const path=useMemo(()=>focus?.steps.flatMap(s=>networkOf(run).links[s.edge].points),[focus,run]);
  const pose=focus && gps && poseAt(schedules[focus.cab],run.initial[focus.cab],time,network);
  return <MapContainer bounds={bounds} zoomSnap={.25} zoomControl className="rush-map trip-leaflet-map">
    <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19}
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'/>
    <Viewport {...props}/>
    {heat && !gps && run.zones.map((z,i)=>{
      const n=frame.arrivals[i]+frame.queue[i], color=tone(frame.surge[i]);
      return <Polygon key={z.cell} positions={z.boundary}
        pathOptions={{color,weight:1,opacity:n ? .75 : .18,fillOpacity:n?Math.min(.65,.18+n*.055):.04}}>
        <Tooltip sticky>{nodes[z.nodes[0]].name} · {frame.arrivals[i]} requests in 2 min · {frame.queue[i]} waiting · {frame.surge[i].toFixed(1)}×</Tooltip>
      </Polygon>;
    })}
    {heat && !focus && run.zones.map((z,i)=>frame.queue[i]+frame.arrivals[i]>0 &&
      <Marker key={z.cell} position={z.center} interactive={false} icon={divIcon({
        className:"rush-hot",iconSize:[34,22],html:'<b style="color:'+tone(frame.surge[i])+'">'+frame.surge[i].toFixed(1)+'×</b>'
      })}/>)}
    {path && <Polyline positions={path} smoothFactor={0} pathOptions={{weight:4,color:"#81f0b0",opacity:.88}}/>}
    {pose && <>
      <GpsView location={pose.position}/>
      <Polyline positions={[pose.raw,pose.position]} pathOptions={{color:"#ffaa59",weight:2,dashArray:"4 4"}}/>
      <CircleMarker center={pose.raw} radius={6} pathOptions={{color:"#fff",fillColor:"#ff8243",fillOpacity:1,weight:2}}><Tooltip>Raw GPS</Tooltip></CircleMarker>
    </>}
    <Vehicles {...props}/>
  </MapContainer>;
}
