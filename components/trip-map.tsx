"use client";

import { useEffect, useMemo, useState } from "react";
import { divIcon, LatLngBounds, LatLngExpression } from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";

export type VehicleKind = "cab" | "auto" | "bus";
type RouteResponse = { code: string; routes?: Array<{ distance: number; duration: number; geometry: { coordinates: [number, number][] } }> };

const origin: [number, number] = [28.6329, 77.2195];
const waypoints: [number, number][] = [origin, [28.6129, 77.2295], [28.5933, 77.2431]];
const fallback: [number, number][] = [origin, [28.6275, 77.221], [28.622, 77.224], [28.617, 77.227], [28.6129, 77.2295], [28.606, 77.234], [28.6, 77.238], [28.5933, 77.2431]];
const vehicles: { kind: VehicleKind; label: string; progressOffset: number }[] = [
  { kind: "cab", label: "Cab", progressOffset: 0 },
  { kind: "auto", label: "Auto", progressOffset: 0.31 },
  { kind: "bus", label: "Bus", progressOffset: 0.63 },
];

function MarkerIcon(kind: VehicleKind) {
  const glyph = kind === "cab" ? "🚕" : kind === "auto" ? "🛺" : "🚌";
  return divIcon({
    className: `x1-vehicle-marker x1-vehicle-${kind}`,
    html: `<span class="vehicle-marker-glyph" aria-hidden="true">${glyph}</span>`,
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

function FitRoute({ points }: { points: LatLngExpression[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(new LatLngBounds(points as [number, number][]), { padding: [36, 36] });
  }, [map, points]);
  return null;
}

export function TripMap({ tick }: { tick: number }) {
  const [route, setRoute] = useState<[number, number][]>(fallback);
  const [routeDistance, setRouteDistance] = useState(3.9);
  const [routeSource, setRouteSource] = useState("Illustrative fallback route");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const coords = waypoints.map(([lat, lon]) => `${lon},${lat}`).join(";");
    const controller = new AbortController();
    fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error("Routing service unavailable"); return response.json() as Promise<RouteResponse>; })
      .then((data) => {
        const selected = data.routes?.[0];
        if (data.code !== "Ok" || !selected) throw new Error("No drivable route returned");
        setRoute(selected.geometry.coordinates.map(([lon, lat]) => [lat, lon]));
        setRouteDistance(selected.distance / 1000);
        setRouteSource("Road route · OpenStreetMap via OSRM");
      })
      .catch(() => setRouteSource("Illustrative fallback route · OSRM unavailable"))
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const line = useMemo(() => route as LatLngExpression[], [route]);
  const progress = (tick % 100) / 100;

  return (
    <div className="trip-map-shell">
      <MapContainer center={origin} zoom={14} scrollWheelZoom className="trip-leaflet-map" zoomControl>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <FitRoute points={line} />
        <Polyline positions={line} pathOptions={{ color: "#06c167", weight: 6, opacity: 0.94, lineCap: "round", lineJoin: "round" }} />
        <Polyline positions={line} pathOptions={{ color: "#b9f2d2", weight: 2, opacity: 0.8, dashArray: "3 10", lineCap: "round" }} />
        {vehicles.map(({ kind, label, progressOffset }) => {
          const routeProgress = (progress + progressOffset) % 1;
          const position = route[Math.min(route.length - 1, Math.floor(routeProgress * route.length))] ?? origin;
          return <Marker key={kind} position={position} icon={MarkerIcon(kind)}><Tooltip direction="top" offset={[0, -16]}>{label} · on shared Delhi route</Tooltip></Marker>;
        })}
      </MapContainer>
      <div className="map-top-overlay">
        <div className="map-tag"><strong>Trip X1-2048</strong>Delhi · Connaught Place → Lodhi Garden</div>
        <Badge variant="success" className="map-live-badge"><span className="status-dot" /> 3 vehicles · {loading ? "Loading road route" : `${routeDistance.toFixed(1)} km shared route`}</Badge>
      </div>
      <div className="map-route-caption">{routeSource} · Cab, auto &amp; bus follow the same road route</div>
    </div>
  );
}
