"use client";
import {useEffect} from "react";
import L from "leaflet";
import {MapContainer,TileLayer,Marker,Tooltip,Polyline,useMap} from "react-leaflet";
import type {Board,Fix} from "@/shared/convoy";

const key=process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const point=(f:Fix):[number,number]=>[f.lat,f.lng];
function Frame({bounds}:{bounds:string}){
  const map=useMap();
  useEffect(()=>{
    const fit=()=>{map.invalidateSize();map.fitBounds(JSON.parse(bounds),{padding:[45,65],maxZoom:16,animate:false});};
    const observer=new ResizeObserver(fit);
    observer.observe(map.getContainer());fit();
    return ()=>observer.disconnect();
  },[map,bounds]);
  return null;
}
export default function LiveMap({board,focus}:{board:Board;focus:string}){
  const visible=board.people.filter(p=>p.fix);
  const pin=board.stop?.fix;
  const selected=visible.find(p=>p.id===focus);
  const positions=selected?[point(selected.fix!)]:[...visible.map(p=>point(p.fix!)),...(pin?[point(pin)]:[])];
  if(!positions.length)return null;
  return <MapContainer className={"cv-map "+(key?"":"cv-osm")} center={positions[0]} zoom={14} zoomControl={false}>
    <TileLayer maxZoom={19} url={key?"https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key="+encodeURIComponent(key):"https://tile.openstreetmap.org/{z}/{x}/{y}.png"}
      attribution={'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'+(key?' © <a href="https://carto.com/attributions">CARTO</a>':"")}/>
    <Frame bounds={JSON.stringify(positions)}/>
    {visible.map(p=>{
      const color=board.now-p.fix!.at>75000?"#a8aea9":p.role==="Lead"?"#54f3aa":p.role==="Sweeper"?"#ffc460":"#95c6ff";
      const badge=L.divIcon({className:"cv-dot",html:'<i style="background:'+color+'"></i>',iconSize:[20,20]});
      return <Marker position={point(p.fix!)} icon={badge} key={p.id}>
        <Tooltip permanent direction="top" offset={[0,-10]}>{p.name}</Tooltip>
      </Marker>;
    })}
    {visible.filter(p=>!selected||selected===p).map(p=><Polyline key={p.id} positions={[...(p.trail??[]),p.fix!].map(point)} pathOptions={{color:"#66dfa5",dashArray:"4 6",weight:3}}/>)}
    {pin&&<Marker position={point(pin)} icon={L.divIcon({className:"cv-pin"})}><Tooltip permanent>{board.stop?.name}</Tooltip></Marker>}
  </MapContainer>;
}
