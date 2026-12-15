"use client";

import { DomEvent, divIcon, latLng } from "leaflet";
import { LocateFixed, Route } from "lucide-react";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Fragment, useEffect, useRef, useState } from "react";
import {actorPose,riderName,type Frame} from "@/shared/living-city";
import {roadPose} from "@/shared/geo-client";
import { RoadMarkers, type Motion } from "./road-markers";

type Point = [number, number];
type DemoMapProps = Motion & { comparison?:import("@/shared/journey").Candidate[]; city:boolean; approach?:Point[]; replay?:number; destination: Point | null; fleetCenter: Point; route: Point[]; stage: string; showHeat: boolean; pickupLabel: string };

const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const TILE_URL = CARTO_KEY
  ? `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`
  : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = CARTO_KEY
  ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions/" target="_blank" rel="noreferrer">CARTO</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';

const passengerIcon=divIcon({
  className:"demo-passenger-marker",
  html:'<span class="pickup-beacon"></span><span class="rider-figure hail"></span>',
  iconSize:[32,44],iconAnchor:[16,41],tooltipAnchor:[0,-39],
});

const poses=["phone","bag","pack"];
const passengerIcons=new Map<string,ReturnType<typeof divIcon>>();
function waitingIcon(id:number,count:number,size:number) {
  const pose=id%poses.length;
  const key=[pose,count,size].join("/");
  const previous=passengerIcons.get(key);
  if(previous) return previous;
  const crowd=count>1;
  const width=Math.round(size*(crowd?1.52:1));
  const height=Math.round(size*88/64);
  const second=crowd?'<span class="rider-figure companion '+poses[(pose+1)%poses.length]+'"></span>':"";
  const badge=count>2?'<span class="rider-count">'+count+'</span>':"";
  const marker=divIcon({
    className:"waiting-agent"+(crowd?" rider-group":""),
    html:second+'<span class="rider-figure '+poses[pose]+'"></span>'+badge,
    iconSize:[width,height],iconAnchor:[width/2,height-2],tooltipAnchor:[0,2-height],
  });
  passengerIcons.set(key,marker);
  return marker;
}

// Mount only while riding. The marker renderer supplies the exact on-road
// position, including on a restored trip or immediately after a reroute.
function RideView({route,...motion}:Motion & {route:Point[]}) {
  const map=useMap();
  const [following,setFollowing]=useState(true);
  const button=useRef<HTMLButtonElement>(null);
  const nextPan=useRef(0);
  useEffect(()=>{
    const el=button.current!;
    DomEvent.disableClickPropagation(el);
    const pause=()=>setFollowing(false);
    map.on("dragstart",pause);
    return ()=>{
      map.off("dragstart",pause);
      DomEvent.off(el);
      map.stop();
    };
  },[map]);

  function track(point:Point) {
    const now=performance.now();
    if (!following || now<nextPan.current) return;
    const first=nextPan.current===0;
    nextPan.current=now+170;
    if (first || !map.getBounds().contains(point)) {
      map.setView(point,first ? 16 : map.getZoom(),{animate:false});
    } else {
      map.panTo(point,{animate:true,duration:.17,easeLinearity:1,noMoveStart:true});
    }
  }

  function toggleView() {
    map.stop();
    if (following) map.fitBounds(route,{padding:[54,54],maxZoom:16,animate:false});
    nextPan.current=0;
    setFollowing(!following);
  }

  return <>
    <RoadMarkers {...motion} onRidePosition={track}/>
    <button ref={button} type="button" className="ride-camera-toggle" onClick={toggleView}>
      {following ? <><Route size={16}/>Full route</> : <><LocateFixed size={16}/>Follow ride</>}
    </button>
  </>;
}

const pickupRadius = 2000;

function Camera({route,city,...motion}:Motion & {route:Point[];city:boolean}) {
  const [exploring,setExploring]=useState(false);
  const map=useMap();
  const [lat,lon]=motion.pickup;
  const key=route.length>1 ? [route[0],route.at(-1),route.length].join(":") : "";
  const fleet=motion.fleet;
  const chosen=motion.choice;
  useEffect(()=>{
    if(chosen) map.fitBounds([chosen.position,[lat,lon],...route],{padding:[45,45],maxZoom:16,animate:false});
    else if(city && fleet.length) map.fitBounds([[lat,lon],...Array.from(new Set(fleet.map(v=>v.road))).flatMap(r=>r.points)],{padding:[36,36],maxZoom:14,animate:false});
    else if (route.length>1) map.fitBounds(route,{padding:[54,54],maxZoom:16,animate:false});
    else {
      const bounds=latLng(lat,lon).toBounds(pickupRadius*2);
      const zoom=map.getBoundsZoom(bounds,true);
      map.setView([lat,lon],zoom,{animate:false});
      const explore=()=>setExploring(true);
      const zoomChanged=()=>setExploring(map.getZoom()<zoom || map.distance(map.getCenter(),[lat,lon])>100);
      map.on("dragstart",explore).on("zoomend",zoomChanged);
      return ()=>{map.off("dragstart",explore).off("zoomend",zoomChanged);};
    }
    // Only reframe on a different itinerary, never a refresh of the same road.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[map,lat,lon,key,city,city?fleet.length:0,chosen,motion.inspect]);
  return <RoadMarkers {...motion} nearbyOnly={!city && !chosen && !motion.trip && !route.length && !exploring}/>;
}

function StreetActivity({frame,heat,inspect,pickup}:{frame:Frame;heat:boolean;inspect?:string;pickup?:Point}){
  const map=useMap();
  const focus=frame.actors.find(a=>a.car.id===inspect);
  const [zoom,setZoom]=useState(map.getZoom());
  useEffect(()=>{
    function update(){setZoom(map.getZoom());}
    map.on("zoomend",update);
    return ()=>{map.off("zoomend",update);};
  },[map]);
  const last=useRef("");
  useEffect(()=>{
    if(!focus){last.current="";return;}
    const point=actorPose(focus).position;
    if(last.current!==focus.car.id || !map.getBounds().pad(-.22).contains(point))
      map.setView(point,15,{animate:false});
    last.current=focus.car.id;
  },[map,focus]);
  // Aggregate waiting orders by screen distance. Heat and roadside figures
  // come from the same requests that dispatch sees on these streets.
  const size=zoom<11.5?16:zoom<14?20:24;
  const groups:{point:Point;id:number;count:number;pixel:ReturnType<typeof map.project>}[]=[];
  const origin=pickup && map.project(pickup,zoom);
  for(const w of frame.waiting){
    const pixel=map.project(w.point,zoom);
    const match=groups.find(g=>g.pixel.distanceTo(pixel)<size*1.65);
    if(match) match.count+=w.count;
    else groups.push({...w,pixel});
  }
  return <>
    {frame.queuePoint && <CircleMarker center={frame.queuePoint} radius={14} pathOptions={{color:"#71c9ff",weight:2}}>
      <Tooltip direction="top">{frame.scenario} · pickup queue</Tooltip></CircleMarker>}
    {focus?.movingTo && <CircleMarker center={focus.movingTo} radius={9} pathOptions={{color:"#ffc460"}}><Tooltip permanent>Staging point</Tooltip></CircleMarker>}
    {heat && frame.forecast.slice(0,6).map(f=><CircleMarker key={f.zone} center={f.point} radius={10} pathOptions={{color:"#ffb556",weight:1}}>
      <Tooltip>Sector {f.zone} · {f.expected} forecast · {f.factor.toFixed(2)}×</Tooltip></CircleMarker>)}
    {groups.map(g=><Fragment key={g.id}>
      {heat && <CircleMarker center={g.point} radius={Math.min(40,17+5*g.count)} interactive={false}
        pathOptions={{weight:0,fillColor:g.count>=3?"#ff553e":"#ffb547",fillOpacity:Math.min(.32,.09+g.count*.04)}}/>}
      {(!origin || origin.distanceTo(g.pixel)>36) &&
      <Marker key={g.count} position={g.point} icon={waitingIcon(g.id,g.count,size)} keyboard={false} zIndexOffset={-500}
        title={g.count>1?g.count+" waiting passengers":riderName(g.id)+" · waiting"}>
        <Tooltip>{g.count>1?g.count+" waiting passengers":riderName(g.id)+" · waiting"}</Tooltip>
      </Marker>}
    </Fragment>)}
    {focus?.destination && <CircleMarker center={focus.destination} radius={7} pathOptions={{color:"#fff",fillColor:"#ff7354",fillOpacity:1}}><Tooltip>Drop-off</Tooltip></CircleMarker>}
  </>;
}

export function DemoMap({ comparison,playback:cityFrame,inspect,onInspect,city,choice,choose,approach,replay, pickup, destination, fleetCenter, fleet, trip, epoch, offset, route, stage, showHeat, pickupLabel }: DemoMapProps) {
  const showPickup=!["ride","checkout","complete"].includes(stage);
  const playback=trip && stage==="complete" && replay!==undefined ? roadPose(trip.road.points,replay) : null;
  return <MapContainer center={pickup} zoom={14} zoomSnap={0.25} scrollWheelZoom className={`demo-leaflet-map${CARTO_KEY ? " carto-tiles" : ""}`} zoomControl>
    {stage==="ride" && trip && !comparison
      ? <RideView playback={cityFrame} key={trip.id} fleet={fleet} pickup={pickup} epoch={epoch} offset={offset} trip={trip} route={route}/>
      : <Camera city={city} playback={cityFrame} inspect={inspect} onInspect={onInspect} choice={choice} choose={choose} key={pickup.join(":")+Boolean(route.length)} pickup={pickup} route={comparison?comparison.flatMap(c=>c.approach.points):route} fleet={playback?[]:fleet} epoch={epoch} offset={offset} trip={trip}/>}
    <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={19} />
    {!trip && !city && !destination && <Circle center={fleetCenter} radius={pickupRadius} interactive={false} pathOptions={{ color: "#06c167", weight: 2, opacity: 0.62, fillColor: "#06c167", fillOpacity: 0.035, dashArray: "7 8" }}/>}
    {!trip && approach && <Polyline positions={approach} smoothFactor={0} pathOptions={{color:"#66ddff",weight:4,dashArray:"5 7"}}/>}
    {playback && trip && <Marker position={playback.position} zIndexOffset={1000} title="Trip replay" icon={divIcon({
      iconSize:[36,46],className:"replay-marker",
      html:`<img alt="" src="/vehicles/${trip.kind}-3d.webp" style="transform:rotate(${playback.heading}deg)" />`
    })}/>}
    {cityFrame && !playback && <StreetActivity frame={cityFrame.frame} pickup={showPickup?pickup:undefined} heat={showHeat} inspect={inspect}/>}
    {!comparison && route.length > 1 && <Polyline smoothFactor={0} positions={route} pathOptions={{ color: "#f5f5f5", weight: 7, opacity: 0.32, lineCap: "round", lineJoin: "round" }} />}
    {comparison?.slice().sort((a,b)=>Number(a.id===trip?.candidate.id)-Number(b.id===trip?.candidate.id)).map(c=><Polyline key={c.id} positions={c.approach.points}
      pathOptions={{weight:c.id===trip?.candidate.id?5:3,opacity:.95,color:c.id===trip?.candidate.id?"#21dd96":"#56abff"}}>
      <Tooltip>{c.id}</Tooltip></Polyline>)}
    {!comparison && trip?.pool && stage==="ride" && [trip.pool.board,trip.pool.exit].map((f,i)=>f>0 && <CircleMarker key={i} center={roadPose(route,f).position} radius={6} pathOptions={{color:"#fff",fillColor:"#9768eb",fillOpacity:1}}>
      <Tooltip>{trip.pool?.name} · {i===0?"pickup":"drop-off"}</Tooltip></CircleMarker>)}
    {!comparison && route.length > 1 && <Polyline smoothFactor={0} positions={route} pathOptions={{ color: "#06c167", weight: 4, opacity: 0.94, lineCap: "round", lineJoin: "round" }} />}
    {trip?.closure && <Circle center={trip.closure} radius={45} pathOptions={{color:"#fd625e",fillOpacity:.4}}><Tooltip permanent>Closed</Tooltip></Circle>}
    {destination && <CircleMarker center={destination} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ed554b", fillOpacity: 1 }}><Tooltip>Destination</Tooltip></CircleMarker>}
    {showPickup &&
      <Marker position={pickup} icon={passengerIcon} title="Passenger waiting at pickup" zIndexOffset={900}>
        <Tooltip direction="top">{stage==="arrived" ? "Driver at pickup" : "Passenger waiting"} · {pickupLabel}</Tooltip>
      </Marker>}
  </MapContainer>;
}
