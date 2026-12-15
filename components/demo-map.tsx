"use client";

import { DomEvent, divIcon, icon, latLng } from "leaflet";
import { LocateFixed, Route } from "lucide-react";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Fragment, useEffect, useRef, useState } from "react";
import {roadPose} from "@/shared/geo-client";
import { RoadMarkers, type Motion } from "./road-markers";

type Point = [number, number];
type DemoMapProps = Motion & { city:boolean; approach?:Point[]; replay?:number; destination: Point | null; fleetCenter: Point; route: Point[]; stage: string; showHeat: boolean; pickupLabel: string };

const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const TILE_URL = CARTO_KEY
  ? `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`
  : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = CARTO_KEY
  ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions/" target="_blank" rel="noreferrer">CARTO</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';

const passengerIcon = icon({
  className:"demo-passenger-marker",
  iconUrl:"/vehicles/waiting-passenger.svg",
  iconSize:[26,38],
  iconAnchor:[13,35],
  tooltipAnchor:[0,-32],
});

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
  },[map,lat,lon,key,city,city?fleet.length:0,chosen]);
  return <RoadMarkers {...motion} nearbyOnly={!city && !chosen && !motion.trip && !route.length && !exploring}/>;
}

export function DemoMap({ city,choice,choose,approach,replay, pickup, destination, fleetCenter, fleet, trip, epoch, offset, route, stage, showHeat, pickupLabel }: DemoMapProps) {
  const playback=trip && stage==="complete" && replay!==undefined ? roadPose(trip.road.points,replay) : null;
  const heatOffsets: Point[] = [[0.035, 0.028], [-0.047, 0.031], [0.021, -0.052], [-0.034, -0.047], [0.066, -0.016], [-0.071, -0.009]];
  return <MapContainer center={pickup} zoom={14} zoomSnap={0.25} scrollWheelZoom className={`demo-leaflet-map${CARTO_KEY ? " carto-tiles" : ""}`} zoomControl>
    {stage==="ride" && trip
      ? <RideView key={trip.id} fleet={fleet} pickup={pickup} epoch={epoch} offset={offset} trip={trip} route={route}/>
      : <Camera city={city} choice={choice} choose={choose} key={pickup.join(":")+Boolean(route.length)} pickup={pickup} route={route} fleet={playback?[]:fleet} epoch={epoch} offset={offset} trip={trip}/>}
    <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={19} />
    {!trip && !city && !destination && <Circle center={fleetCenter} radius={pickupRadius} interactive={false} pathOptions={{ color: "#06c167", weight: 2, opacity: 0.62, fillColor: "#06c167", fillOpacity: 0.035, dashArray: "7 8" }}/>}
    {!trip && approach && <Polyline positions={approach} smoothFactor={0} pathOptions={{color:"#66ddff",weight:4,dashArray:"5 7"}}/>}
    {playback && trip && <Marker position={playback.position} zIndexOffset={1000} title="Trip replay" icon={divIcon({
      iconSize:[36,46],className:"replay-marker",
      html:`<img alt="" src="/vehicles/${trip.kind}-3d.webp" style="transform:rotate(${playback.heading}deg)" />`
    })}/>}
    {showHeat && !playback && heatOffsets.map(([dx, dy], index) => <Fragment key={index}>
      <CircleMarker center={[pickup[0] + dy / 5, pickup[1] + dx / 5]} radius={36 + (index % 3) * 8} pathOptions={{ color: "#ff8a3d", weight: 0, fillColor: index % 2 ? "#f2b84b" : "#ff623e", fillOpacity: 0.12 }} />
      <CircleMarker center={[pickup[0] + dy / 5, pickup[1] + dx / 5]} radius={19 + (index % 3) * 5} pathOptions={{ color: "#ffad56", weight: 0, fillColor: "#ff762f", fillOpacity: 0.18 }} />
      <CircleMarker center={[pickup[0] + dy / 5, pickup[1] + dx / 5]} radius={7 + (index % 3) * 2} pathOptions={{ color: "#ffe0a6", weight: 1, fillColor: "#ff7138", fillOpacity: 0.54 }}><Tooltip>Illustrative request demand · {12 + index * 7} requests</Tooltip></CircleMarker>
    </Fragment>)}
    {route.length > 1 && <Polyline smoothFactor={0} positions={route} pathOptions={{ color: "#f5f5f5", weight: 7, opacity: 0.32, lineCap: "round", lineJoin: "round" }} />}
    {route.length > 1 && <Polyline smoothFactor={0} positions={route} pathOptions={{ color: "#06c167", weight: 4, opacity: 0.94, lineCap: "round", lineJoin: "round" }} />}
    {destination && <CircleMarker center={destination} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ed554b", fillOpacity: 1 }}><Tooltip>Destination</Tooltip></CircleMarker>}
    {!["ride","checkout","complete"].includes(stage) &&
      <Marker position={pickup} icon={passengerIcon} alt="Passenger waiting at pickup" zIndexOffset={900}>
        <Tooltip direction="top">{stage==="arrived" ? "Driver at pickup" : "Passenger waiting"} · {pickupLabel}</Tooltip>
      </Marker>}
  </MapContainer>;
}
