"use client";

import { divIcon } from "leaflet";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Fragment, useEffect } from "react";

type Point = [number, number];
type VehicleKind = "cab" | "auto" | "bike";
type DemoMapProps = { pickup: Point; destination: Point | null; fleetCenter: Point; driver: Point | null; route: Point[]; stage: string; showHeat: boolean; vehicle: VehicleKind };

const driverIcon = (kind: VehicleKind) => divIcon({ className: "demo-car-marker", html: `<img src="/vehicles/${kind}-3d.webp" alt="" />`, iconSize: [50, 42], iconAnchor: [25, 21] });
const passengerIcon = divIcon({ className: "demo-passenger-marker", html: '<span class="passenger-pin"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.1"/><path d="M12 10v6m-5 7 1.8-6 3.2-2 3.2 2 1.8 6M7 13l5 2 5-2"/></svg><b>YOU</b></span>', iconSize: [52, 62], iconAnchor: [26, 58] });
const fleetIcon = divIcon({ className: "demo-fleet-marker", html: '<span></span>', iconSize: [9, 9], iconAnchor: [4, 4] });

function Recenter({ point }: { point: Point }) {
  const map = useMap();
  useEffect(() => { map.flyTo(point, 13, { duration: 0.8 }); }, [map, point]);
  return null;
}

function FitRoute({ points }: { points: Point[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [72, 72], maxZoom: 13, animate: true });
  }, [map, points]);
  return null;
}

function interpolateFleet(center: Point, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const angle = index * 2.399963;
    const radius = 0.006 + (index % 8) * 0.0036;
    return [center[0] + Math.sin(angle) * radius, center[1] + Math.cos(angle) * radius * 0.72] as Point;
  });
}

export function DemoMap({ pickup, destination, fleetCenter, driver, route, stage, showHeat, vehicle }: DemoMapProps) {
  const fleet = interpolateFleet(fleetCenter, driver ? 29 : 30);
  const heatOffsets: Point[] = [[0.014, 0.010], [-0.018, 0.012], [0.010, -0.018], [-0.014, -0.016], [0.026, -0.004], [-0.028, -0.003]];
  return <MapContainer center={pickup} zoom={13} scrollWheelZoom className="demo-leaflet-map" zoomControl>
    <Recenter point={pickup} />
    <FitRoute points={route} />
    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
    <Circle center={fleetCenter} radius={15000} pathOptions={{ color: "#06c167", weight: 1, opacity: 0.38, fillColor: "#06c167", fillOpacity: 0.025, dashArray: "5 8" }} />
    {showHeat && heatOffsets.map(([dx, dy], index) => <Fragment key={index}>
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={36 + (index % 3) * 8} pathOptions={{ color: "#ff8a3d", weight: 0, fillColor: index % 2 ? "#f2b84b" : "#ff623e", fillOpacity: 0.12 }} />
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={19 + (index % 3) * 5} pathOptions={{ color: "#ffad56", weight: 0, fillColor: "#ff762f", fillOpacity: 0.18 }} />
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={7 + (index % 3) * 2} pathOptions={{ color: "#ffe0a6", weight: 1, fillColor: "#ff7138", fillOpacity: 0.54 }}><Tooltip>Illustrative request demand · {12 + index * 7} requests</Tooltip></CircleMarker>
    </Fragment>)}
    {fleet.map((point, index) => <Marker key={index} position={point} icon={fleetIcon}><Tooltip>Available synthetic fleet vehicle</Tooltip></Marker>)}
    {route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#f5f5f5", weight: 7, opacity: 0.32, lineCap: "round", lineJoin: "round" }} />}
    {route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#06c167", weight: 4, opacity: 0.94, lineCap: "round", lineJoin: "round" }} />}
    {destination && <CircleMarker center={destination} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ed554b", fillOpacity: 1 }}><Tooltip>Destination</Tooltip></CircleMarker>}
    {driver && <Marker position={driver} icon={driverIcon(vehicle)} zIndexOffset={800}><Tooltip>{stage === "ride" ? "Your ride is underway" : "Your driver · approaching pickup"}</Tooltip></Marker>}
    <Marker position={pickup} icon={passengerIcon} zIndexOffset={900}><Tooltip>{stage === "arrived" || stage === "assigned" ? "Passenger standing at pickup · waiting for driver" : "Pickup point · passenger"}</Tooltip></Marker>
  </MapContainer>;
}
