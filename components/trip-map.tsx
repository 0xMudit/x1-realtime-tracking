"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { divIcon, LatLngBounds, LatLngExpression } from "leaflet";
import { Expand, Shrink } from "lucide-react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import delhiRoutes from "./delhi-routes.json";

type VehicleKind = "cab" | "auto" | "bus" | "bike";
type RouteKey = keyof typeof delhiRoutes;
type FleetVehicle = { id: string; kind: VehicleKind; routeIndex: number; offset: number; duration: number };

const routeEntries = Object.entries(delhiRoutes) as [RouteKey, [number, number][]][];
const routeColors = ["#06c167", "#66a3ff", "#ffc857", "#f47a9b", "#58d7d1"];
const center: [number, number] = [28.625, 77.228];

const initialFleet: FleetVehicle[] = [
  ...Array.from({ length: 5 }, (_, index) => ({ id: `CAB-${String(index + 1).padStart(2, "0")}`, kind: "cab" as const, routeIndex: index % routeEntries.length, offset: (index * 17 + 5) % 47, duration: 26 + (index * 7) % 17 })),
  ...Array.from({ length: 5 }, (_, index) => ({ id: `AUTO-${String(index + 1).padStart(2, "0")}`, kind: "auto" as const, routeIndex: (index + 2) % routeEntries.length, offset: (index * 13 + 9) % 43, duration: 25 + (index * 9) % 18 })),
  ...Array.from({ length: 5 }, (_, index) => ({ id: `BUS-${String(index + 1).padStart(2, "0")}`, kind: "bus" as const, routeIndex: (index + 1) % routeEntries.length, offset: (index * 11 + 3) % 51, duration: 34 + (index * 5) % 16 })),
  ...Array.from({ length: 15 }, (_, index) => ({ id: `BIKE-${String(index + 1).padStart(2, "0")}`, kind: "bike" as const, routeIndex: (index * 2) % routeEntries.length, offset: (index * 7 + 1) % 49, duration: 22 + (index * 3) % 20 })),
];

const glyph: Record<VehicleKind, string> = { cab: "🚕", auto: "🛺", bus: "🚌", bike: "🏍️" };
const vehicleName: Record<VehicleKind, string> = { cab: "Cab", auto: "Auto", bus: "Bus", bike: "Bike" };

function createVehicleIcon(kind: VehicleKind) {
  return divIcon({
    className: `x1-vehicle-marker x1-vehicle-${kind}`,
    html: `<span class="vehicle-marker-glyph" aria-hidden="true">${glyph[kind]}</span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

function FitDelhiRoutes({ points }: { points: LatLngExpression[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(new LatLngBounds(points as [number, number][]), { padding: [44, 44] });
  }, [map, points]);
  return null;
}

function completionMessage(vehicle: FleetVehicle, tripNumber: number) {
  if (vehicle.kind === "bus") return `Stop reached · Trip ${tripNumber} complete`;
  if (vehicle.kind === "bike") return tripNumber % 2 ? `Delivered · payment done · ${vehicle.id}` : `Reached destination · ${vehicle.id}`;
  if (vehicle.kind === "auto") return `Ride complete · payment done · ${vehicle.id}`;
  return `Passenger dropped · payment done · ${vehicle.id}`;
}

export function TripMap({ tick }: { tick: number }) {
  const shellRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const routePoints = useMemo(() => routeEntries.flatMap(([, coords]) => coords.map(([lon, lat]) => [lat, lon] as [number, number])), []);
  const leafletPoints = useMemo(() => routePoints as LatLngExpression[], [routePoints]);
  const icons = useMemo(() => ({ cab: createVehicleIcon("cab"), auto: createVehicleIcon("auto"), bus: createVehicleIcon("bus"), bike: createVehicleIcon("bike") }), []);

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  const fleet = useMemo(() => initialFleet.map((vehicle) => {
    const cycle = Math.floor((tick + vehicle.offset) / vehicle.duration);
    const step = (tick + vehicle.offset) % vehicle.duration;
    const routeIndex = (vehicle.routeIndex + cycle) % routeEntries.length;
    const route = routeEntries[routeIndex][1];
    const positionIndex = Math.min(route.length - 1, Math.floor((step / vehicle.duration) * route.length));
    const [lon, lat] = route[positionIndex];
    const destinationNotice = step === 0;
    return {
      ...vehicle,
      tripNumber: cycle + 1,
      routeName: routeEntries[routeIndex][0].replaceAll("_", " → "),
      position: [lat, lon] as [number, number],
      notice: destinationNotice ? completionMessage(vehicle, cycle) : "",
    };
  }), [tick]);
  const activeArrival = fleet.find((vehicle) => vehicle.notice);

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    if (document.fullscreenElement) await document.exitFullscreen();
    else await shell.requestFullscreen();
  }

  return (
    <div ref={shellRef} className="trip-map-shell">
      <MapContainer center={center} zoom={13} scrollWheelZoom className="trip-leaflet-map" zoomControl>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <FitDelhiRoutes points={leafletPoints} />
        {routeEntries.map(([name, coordinates], index) => {
          const line = coordinates.map(([lon, lat]) => [lat, lon] as [number, number]);
          return <Polyline key={name} positions={line} pathOptions={{ color: routeColors[index % routeColors.length], weight: 4, opacity: 0.86, lineCap: "round", lineJoin: "round" }} />;
        })}
        {fleet.map((vehicle) => <Marker key={vehicle.id} position={vehicle.position} icon={icons[vehicle.kind]}>
          <Tooltip direction="top" offset={[0, -13]}>
            <strong>{glyph[vehicle.kind]} {vehicle.id}</strong><br />
            {vehicle.notice || `${vehicleName[vehicle.kind]} · trip ${vehicle.tripNumber}`}<br />
            {vehicle.routeName}
          </Tooltip>
          {vehicle.notice && vehicle.id === activeArrival?.id && <Tooltip permanent direction="top" offset={[0, -18]} className="trip-complete-tooltip">📍 {vehicle.notice}</Tooltip>}
        </Marker>)}
      </MapContainer>
      <div className="map-top-overlay">
        <div className="map-tag"><strong>Delhi live fleet · synthetic</strong>Connaught Place · India Gate · Lodhi Garden · Red Fort</div>
        <div className="map-overlay-actions"><Badge variant="success" className="map-live-badge"><span className="status-dot" /> 30 vehicles · updating</Badge><Button variant="outline" size="sm" className="map-fullscreen-button" onClick={toggleFullscreen}><span className="map-fullscreen-label">{isFullscreen ? "Exit full screen" : "Full screen map"}</span>{isFullscreen ? <Shrink size={14} /> : <Expand size={14} />}</Button></div>
      </div>
      <div className="map-route-caption">5 road routes · intersecting Delhi corridors · vehicles start a new synthetic trip after arrival</div>
      <div className="fleet-legend" aria-label="Fleet mix"><span>🚕 5 cabs</span><span>🛺 5 autos</span><span>🚌 5 buses</span><span>🏍️ 15 bikes</span></div>
    </div>
  );
}
