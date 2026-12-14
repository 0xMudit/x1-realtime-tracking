"use client";

import { useEffect, useMemo, useState } from "react";
import { divIcon, LatLngBounds, LatLngExpression } from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";

export type VehicleKind = "cab" | "auto" | "bus";
type RouteResponse = { code: string; routes?: Array<{ distance: number; duration: number; geometry: { coordinates: [number, number][] } }> };

const origin: [number, number] = [37.7749, -122.4194];
const waypoints: [number, number][] = [origin, [37.7792, -122.4148], [37.7827, -122.4081], [37.7867, -122.4045], [37.7891, -122.3998]];
const fallback: [number, number][] = [origin, [37.7762, -122.4177], [37.7774, -122.4151], [37.7792, -122.4148], [37.7804, -122.4112], [37.7827, -122.4081], [37.7847, -122.4068], [37.7867, -122.4045], [37.7881, -122.4021], [37.7891, -122.3998]];
const vehicleLabels: Record<VehicleKind, string> = { cab: "Ride", auto: "Auto", bus: "Bus" };

function MarkerIcon(kind: VehicleKind) {
  const glyph = kind === "cab" ? "🚕" : kind === "auto" ? "🛺" : "🚌";
  return divIcon({
    className: "x1-vehicle-marker",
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

export function TripMap({ vehicle, tick }: { vehicle: VehicleKind; tick: number }) {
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

  const position = useMemo(() => route[Math.floor((tick % 100) / 100 * route.length)] ?? route[0] ?? origin, [route, tick]);
  const line = useMemo(() => route as LatLngExpression[], [route]);
  const icon = useMemo(() => MarkerIcon(vehicle), [vehicle]);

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
        <Marker position={position} icon={icon} />
      </MapContainer>
      <div className="map-top-overlay">
        <div className="map-tag"><strong>Trip X1-2048</strong>San Francisco · simulated route</div>
        <Badge variant="success" className="map-live-badge"><span className="status-dot" /> {vehicleLabels[vehicle]} · {loading ? "Loading road route" : `${routeDistance.toFixed(1)} km route`}</Badge>
      </div>
      <div className="map-route-caption">{routeSource} · vehicle follows route geometry</div>
    </div>
  );
}
