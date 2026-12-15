"use client";

import { divIcon } from "leaflet";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import { Fragment, useEffect, useState } from "react";
import { distanceKm } from "@/shared/geo-client";

type Point = [number, number];
type VehicleKind = "cab" | "auto" | "bus" | "bike";
type FleetVehicle = { id: string; type: VehicleKind; driver: string; position: Point; speedKmh: number };
type DemoMapProps = { pickup: Point; destination: Point | null; fleetCenter: Point; fleet: FleetVehicle[]; assignedVehicleId: string | null; driver: Point | null; route: Point[]; stage: string; showHeat: boolean; vehicle: VehicleKind; pickupLabel: string };

const CARTO_KEY = process.env.NEXT_PUBLIC_CARTO_BASEMAP_KEY?.trim();
const TILE_URL = CARTO_KEY
  ? `https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`
  : "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION = CARTO_KEY
  ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a> &copy; <a href="https://carto.com/attributions/" target="_blank" rel="noreferrer">CARTO</a>'
  : '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>';

const driverIcon = (kind: VehicleKind) => divIcon({ className: "demo-car-marker", html: `<img src="/vehicles/${kind}-3d.webp" alt="" />`, iconSize: [50, 42], iconAnchor: [25, 21] });
const passengerIcon = divIcon({ className: "demo-passenger-marker", html: '<span class="passenger-pin"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="6" r="3.1"/><path d="M12 10v6m-5 7 1.8-6 3.2-2 3.2 2 1.8 6M7 13l5 2 5-2"/></svg><b>YOU</b></span>', iconSize: [52, 62], iconAnchor: [26, 58] });
const fleetIcon = (kind: VehicleKind) => divIcon({ className: `demo-fleet-marker demo-fleet-${kind}`, html: `<img src="/vehicles/${kind}-3d.webp" alt="" />`, iconSize: kind === "bus" ? [39, 25] : kind === "cab" ? [31, 23] : [27, 25], iconAnchor: kind === "bus" ? [19, 12] : [13, 12] });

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

function FleetMarkers({ fleet, pickup, assigned, driver }: { fleet: FleetVehicle[]; pickup: Point; assigned: string | null; driver: Point | null }) {
  const [, refresh] = useState(0);
  const map = useMapEvents({ zoomend: () => refresh((n) => n + 1), moveend: () => refresh((n) => n + 1) });
  const occupied = [map.latLngToLayerPoint(pickup)];
  if (driver) occupied.push(map.latLngToLayerPoint(driver));
  const visible = [...fleet].filter((v) => v.id !== assigned)
    .sort((a, b) => distanceKm(a.position, pickup) - distanceKm(b.position, pickup))
    .filter((v) => {
      const point = map.latLngToLayerPoint(v.position);
      if (occupied.some((other) => other.distanceTo(point) < 32)) return false;
      occupied.push(point);
      return true;
    });
  return visible.map((v) => <Marker key={v.id} position={v.position} icon={fleetIcon(v.type)}><Tooltip>{v.type.toUpperCase()} · {v.id} · {v.driver} · synthetic vehicle</Tooltip></Marker>);
}

export function DemoMap({ pickup, destination, fleetCenter, fleet, assignedVehicleId, driver, route, stage, showHeat, vehicle, pickupLabel }: DemoMapProps) {
  const heatOffsets: Point[] = [[0.035, 0.028], [-0.047, 0.031], [0.021, -0.052], [-0.034, -0.047], [0.066, -0.016], [-0.071, -0.009]];
  return <MapContainer center={pickup} zoom={11} scrollWheelZoom className={`demo-leaflet-map${CARTO_KEY ? " carto-tiles" : ""}`} zoomControl>
    <Recenter point={pickup} />
    <FitRoute points={route} />
    <TileLayer attribution={TILE_ATTRIBUTION} url={TILE_URL} maxZoom={19} />
    <Circle center={fleetCenter} radius={20000} pathOptions={{ color: "#06c167", weight: 2, opacity: 0.62, fillColor: "#06c167", fillOpacity: 0.035, dashArray: "7 8" }}><Tooltip permanent direction="center" className="service-radius-tooltip">20 km X1 service area</Tooltip></Circle>
    {showHeat && heatOffsets.map(([dx, dy], index) => <Fragment key={index}>
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={36 + (index % 3) * 8} pathOptions={{ color: "#ff8a3d", weight: 0, fillColor: index % 2 ? "#f2b84b" : "#ff623e", fillOpacity: 0.12 }} />
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={19 + (index % 3) * 5} pathOptions={{ color: "#ffad56", weight: 0, fillColor: "#ff762f", fillOpacity: 0.18 }} />
      <CircleMarker center={[pickup[0] + dy, pickup[1] + dx]} radius={7 + (index % 3) * 2} pathOptions={{ color: "#ffe0a6", weight: 1, fillColor: "#ff7138", fillOpacity: 0.54 }}><Tooltip>Illustrative request demand · {12 + index * 7} requests</Tooltip></CircleMarker>
    </Fragment>)}
    <FleetMarkers fleet={fleet} pickup={pickup} assigned={assignedVehicleId} driver={driver} />
    {route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#f5f5f5", weight: 7, opacity: 0.32, lineCap: "round", lineJoin: "round" }} />}
    {route.length > 1 && <Polyline positions={route} pathOptions={{ color: "#06c167", weight: 4, opacity: 0.94, lineCap: "round", lineJoin: "round" }} />}
    {destination && <CircleMarker center={destination} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ed554b", fillOpacity: 1 }}><Tooltip>Destination</Tooltip></CircleMarker>}
    {driver && <Marker position={driver} icon={driverIcon(vehicle)} zIndexOffset={800}><Tooltip>{stage === "ride" ? "Your ride is underway" : stage === "arrived" ? "Driver at pickup" : "Your driver"}</Tooltip></Marker>}
    {!["arrived","ride","checkout","complete"].includes(stage) && <Marker position={pickup} icon={passengerIcon} zIndexOffset={900}><Tooltip>{stage === "arrived" || stage === "assigned" ? `Passenger standing at pickup · ${pickupLabel} · waiting for driver` : `Pickup point · ${pickupLabel}`}</Tooltip></Marker>}</MapContainer>;
}
