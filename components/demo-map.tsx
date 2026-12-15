"use client";

import { divIcon } from "leaflet";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Fragment, useEffect } from "react";
import { RoadMarkers, type Motion } from "./road-markers";

type Point = [number, number];
type DemoMapProps = Motion & { destination: Point | null; fleetCenter: Point; route: Point[]; stage: string; showHeat: boolean; pickupLabel: string };

const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const TILE_URL = CARTO_KEY
  ? `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`
  : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = CARTO_KEY
  ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions/" target="_blank" rel="noreferrer">CARTO</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';

const passengerIcon = divIcon({ className: "demo-passenger-marker", html: '<span class="passenger-pin"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.1"/><path d="M12 10v6m-5 7 1.8-6 3.2-2 3.2 2 1.8 6M7 13l5 2 5-2"/></svg><b>YOU</b></span>', iconSize: [52, 62], iconAnchor: [26, 58] });

function Camera({point,route}:{point:Point;route:Point[]}) {
  const map=useMap();
  const [lat,lon]=point;
  const key=route.length>1 ? [route[0],route.at(-1),route.length].join(":") : "";
  useEffect(()=>{
    if (route.length>1) map.fitBounds(route,{padding:[54,54],maxZoom:16,animate:false});
    else map.setView([lat,lon],14,{animate:false});
    // Only reframe on a different itinerary, never a refresh of the same road.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[map,lat,lon,key]);
  return null;
}

export function DemoMap({ pickup, destination, fleetCenter, fleet, trip, epoch, offset, route, stage, showHeat, pickupLabel }: DemoMapProps) {
  const heatOffsets: Point[] = [[0.035, 0.028], [-0.047, 0.031], [0.021, -0.052], [-0.034, -0.047], [0.066, -0.016], [-0.071, -0.009]];
  return <MapContainer center={pickup} zoom={11} scrollWheelZoom className={`demo-leaflet-map${CARTO_KEY ? " carto-tiles" : ""}`} zoomControl>
    <Camera point={pickup} route={route}/>
    <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={19} />
    <Circle center={fleetCenter} radius={20000} pathOptions={{ color: "#06c167", weight: 2, opacity: 0.62, fillColor: "#06c167", fillOpacity: 0.035, dashArray: "7 8" }}><Tooltip direction="center" className="service-radius-tooltip">20 km X1 service area</Tooltip></Circle>
    {showHeat && heatOffsets.map(([dx, dy], index) => <Fragment key={index}>
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={36 + (index % 3) * 8} pathOptions={{ color: "#ff8a3d", weight: 0, fillColor: index % 2 ? "#f2b84b" : "#ff623e", fillOpacity: 0.12 }} />
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={19 + (index % 3) * 5} pathOptions={{ color: "#ffad56", weight: 0, fillColor: "#ff762f", fillOpacity: 0.18 }} />
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={7 + (index % 3) * 2} pathOptions={{ color: "#ffe0a6", weight: 1, fillColor: "#ff7138", fillOpacity: 0.54 }}><Tooltip>Illustrative request demand · {12 + index * 7} requests</Tooltip></CircleMarker>
    </Fragment>)}
    <RoadMarkers fleet={fleet} pickup={pickup} epoch={epoch} offset={offset} trip={trip}/>
    {route.length > 1 && <Polyline smoothFactor={0} positions={route} pathOptions={{ color: "#f5f5f5", weight: 7, opacity: 0.32, lineCap: "round", lineJoin: "round" }} />}
    {route.length > 1 && <Polyline smoothFactor={0} positions={route} pathOptions={{ color: "#06c167", weight: 4, opacity: 0.94, lineCap: "round", lineJoin: "round" }} />}
    {destination && <CircleMarker center={destination} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ed554b", fillOpacity: 1 }}><Tooltip>Destination</Tooltip></CircleMarker>}
    {!["arrived","ride","checkout","complete"].includes(stage) && <Marker position={pickup} icon={passengerIcon} zIndexOffset={900}><Tooltip>{stage === "arrived" || stage === "assigned" ? `Passenger standing at pickup · ${pickupLabel} · waiting for driver` : `Pickup point · ${pickupLabel}`}</Tooltip></Marker>}</MapContainer>;
}
