"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { divIcon, LatLngBounds, LatLngExpression } from "leaflet";
import { ChevronDown, Circle, Expand, LocateFixed, Search, Shrink, SlidersHorizontal, Waypoints } from "lucide-react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import profiles from "./fleet-profiles.json";
import routes from "./delhi-fleet-routes.json";

type Kind = "cab" | "auto" | "bus" | "bike";
type RouteData = { origin: [number, number]; destination: [number, number]; distanceMeters: number; durationSeconds: number; coordinates: [number, number][]; source: string };
type Profile = { id: string; type: Kind; sector: string; area: string; origin: string; destination: string; driver: string; nominalSpeedKmh: number; passengers: number };
type Vehicle = Profile & { position: [number, number]; heading: number; speed: number; progress: number; trip: number; sequence: number; route: RouteData; history: [number, number][]; eventAt: string; direction: 1 | -1 };
const fleetProfiles = profiles as Profile[];
const routeByVehicle = routes as unknown as Record<string, RouteData>;
const kinds: Kind[] = ["cab", "auto", "bus", "bike"];
const kindMeta: Record<Kind, { color: string; label: string }> = {
  cab: { color: "#eaf1f4", label: "Cab" },
  auto: { color: "#0b8f58", label: "Auto" },
  bus: { color: "#e53935", label: "Bus" },
  bike: { color: "#f39a26", label: "Bike" },
};
const sectorNames = [...new Set(fleetProfiles.map((v) => v.sector))];
const seed = (value: string) => [...value].reduce((sum, char) => ((sum * 31 + char.charCodeAt(0)) >>> 0), 7);
const radians = (value: number) => value * Math.PI / 180;
function meters(a: [number, number], b: [number, number]) {
  const dLat = radians(b[1] - a[1]), dLon = radians(b[0] - a[0]);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(x));
}
function sample(route: RouteData, rawProgress: number, direction: 1 | -1) {
  const coordinates = direction === 1 ? route.coordinates : [...route.coordinates].reverse();
  const lengths = new Array(coordinates.length).fill(0);
  for (let i = 1; i < coordinates.length; i++) lengths[i] = lengths[i - 1] + meters(coordinates[i - 1], coordinates[i]);
  const target = Math.max(0, Math.min(1, rawProgress)) * lengths[lengths.length - 1];
  let index = 1;
  while (index < lengths.length - 1 && lengths[index] < target) index++;
  const part = (target - lengths[index - 1]) / Math.max(0.001, lengths[index] - lengths[index - 1]);
  const a = coordinates[index - 1], b = coordinates[index];
  return { point: [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part] as [number, number], heading: (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI + 360) % 360 };
}
function vehicleArt(kind: Kind, color: string) {
  const defs = `<defs><linearGradient id="paint-${kind}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#263039"/><stop offset=".14" stop-color="${color}"/><stop offset=".45" stop-color="#fff" stop-opacity=".78"/><stop offset=".61" stop-color="${color}"/><stop offset=".88" stop-color="${color}"/><stop offset="1" stop-color="#263039"/></linearGradient><linearGradient id="glass-${kind}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#334b58"/><stop offset=".42" stop-color="#15252e"/><stop offset=".7" stop-color="#273d47"/><stop offset="1" stop-color="#10191e"/></linearGradient><linearGradient id="glass-glint-${kind}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#effaff" stop-opacity=".72"/><stop offset=".4" stop-color="#b8e8f6" stop-opacity=".12"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient><linearGradient id="rubber-${kind}" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#080b0d"/><stop offset=".5" stop-color="#42494a"/><stop offset="1" stop-color="#080b0d"/></linearGradient><filter id="soft-shadow-${kind}" x="-50%" y="-30%" width="200%" height="190%"><feGaussianBlur stdDeviation="1.8"/></filter></defs>`;
  if (kind === "cab") return `<svg class="vehicle-art vehicle-art-cab" viewBox="0 0 40 60" aria-hidden="true">${defs}<ellipse cx="22" cy="34" rx="13" ry="22" fill="#000" opacity=".66" filter="url(#soft-shadow-${kind})"/><g><path d="M11 9 14 5.5Q20 1 26 5.5L29 9l5 9 2 9v20q0 7-7 8H12q-7-1-7-8V27l2-9z" fill="url(#paint-${kind})" stroke="#9aa6aa" stroke-width="1.2"/><path d="M11 17 14 9q1-3 6-3t6 3l3 8z" fill="url(#glass-${kind})" stroke="#83969c" stroke-width="1"/><path d="m13 15 4-7q1-1 3-1v8z" fill="url(#glass-glint-${kind})" opacity=".58"/><path d="M11 19h18l2 7H9z" fill="#f8fcfc" stroke="#b7c3c6" stroke-width=".8"/><path d="M10 29h20v10H10z" fill="url(#glass-${kind})" stroke="#718087" stroke-width="1"/><path d="M12 30h6v7h-6z" fill="url(#glass-glint-${kind})" opacity=".45"/><path d="M12 42h16l-2 5H14z" fill="url(#glass-${kind})" stroke="#89999d" stroke-width=".8"/><path d="M9 28h22M11 40h18" stroke="#fff" stroke-opacity=".72" stroke-width=".8"/><path d="M5 19h3v8H5zm27 0h3v8h-3z" fill="url(#rubber-${kind})" stroke="#81898a" stroke-width=".65"/><path d="M8 12 5 14M32 12l3 2" stroke="#d6e0e1" stroke-width="1.7" stroke-linecap="round"/><path d="M7 47h4v3H7zm22 0h4v3h-4z" fill="#df4e4b" stroke="#ffd2be" stroke-width=".6"/><path d="M12 53h16" stroke="#dce6e6" stroke-width="1"/><path d="M17 17h6v2h-6z" fill="#dce5e5" stroke="#93a2a3" stroke-width=".6"/></g></svg>`;
  if (kind === "auto") return `<svg class="vehicle-art vehicle-art-auto" viewBox="0 0 40 60" aria-hidden="true">${defs}<ellipse cx="22" cy="35" rx="14" ry="21" fill="#000" opacity=".66" filter="url(#soft-shadow-${kind})"/><path d="M17 6q3-4 6 0l4 6 6 7 2 9v17q0 8-8 9H13q-8-1-8-9V28l2-9 6-7z" fill="url(#paint-${kind})" stroke="#087747" stroke-width="1.3"/><path d="M11 17 15 8q5-4 10 0l5 9v5H10z" fill="#f0c83d" stroke="#fff0a2" stroke-width="1"/><path d="M13 18 16 10q4-3 8 0l4 8v4H12z" fill="url(#glass-${kind})" stroke="#d4e9df" stroke-width="1"/><path d="m15 17 3-6h3v7h-7z" fill="url(#glass-glint-${kind})" opacity=".5"/><path d="M11 26q0-2 3-2h12q3 0 3 2v13H11z" fill="url(#glass-${kind})" stroke="#e0f0e8" stroke-width="1"/><path d="M13 27h5v10h-5z" fill="url(#glass-glint-${kind})" opacity=".42"/><path d="M9 41h22v4H9z" fill="#d8e6de" stroke="#fff" stroke-width=".65"/><path d="M4 26h4v10H4zm28 0h4v10h-4z" fill="url(#rubber-${kind})" stroke="#7d8b84" stroke-width=".6"/><path d="M8 18h4v4H8zm20 0h4v4h-4z" fill="#f7fff8"/><path d="M12 50h4v2h-4zm12 0h4v2h-4z" fill="#e24f46"/><path d="M16 5h8" stroke="#eafff2" stroke-width="1.2" stroke-linecap="round"/><path d="M9 43h22" stroke="#fff" stroke-opacity=".64" stroke-width=".8"/></svg>`;
  if (kind === "bus") return `<svg class="vehicle-art vehicle-art-bus" viewBox="0 0 44 62" aria-hidden="true">${defs}<ellipse cx="24" cy="36" rx="17" ry="23" fill="#000" opacity=".68" filter="url(#soft-shadow-${kind})"/><path d="M11 4h22q6 0 6 7v39q0 7-7 7H12q-7 0-7-7V11q0-7 6-7Z" fill="url(#paint-${kind})" stroke="#8f1e1b" stroke-width="1.4"/><path d="M10 11q0-3 4-3h13v10H9z" fill="url(#glass-${kind})" stroke="#f5c8c5" stroke-width=".9"/><path d="M29 8h3q3 0 3 3v7h-6z" fill="url(#glass-${kind})" stroke="#f5c8c5" stroke-width=".9"/><path d="m11 10 7-1v7h-9z" fill="url(#glass-glint-${kind})" opacity=".5"/><path d="M9 21h7v12H9zm9 0h7v12h-7zm9 0h7v12h-7z" fill="url(#glass-${kind})" stroke="#f0a19e" stroke-width=".75"/><path d="M10 22h3v9h-3zm9 0h3v9h-3zm9 0h3v9h-3z" fill="url(#glass-glint-${kind})" opacity=".36"/><path d="M9 36h26v6H9z" fill="#fff0ef" stroke="#fff" stroke-width=".75"/><path d="M10 45h24v3H10z" fill="#902523" stroke="#d78883" stroke-width=".65"/><path d="M3 10h4v7H3zm34 0h4v7h-4zM3 22h4v7H3zm34 0h4v7h-4zM3 34h4v7H3zm34 0h4v7h-4zM3 45h4v7H3zm34 0h4v7h-4z" fill="url(#rubber-${kind})" stroke="#8a999e" stroke-width=".6"/><path d="M8 12h3v3H8zm0 12h3v3H8zm0 12h3v3H8zm0 11h3v3H8zm22-35h3v3h-3zm0 12h3v3h-3zm0 12h3v3h-3zm0 11h3v3h-3z" fill="#111719" stroke="#9ba3a4" stroke-width=".6"/><circle cx="9.5" cy="13.5" r="1" fill="#aeb6b7"/><circle cx="9.5" cy="25.5" r="1" fill="#aeb6b7"/><circle cx="9.5" cy="37.5" r="1" fill="#aeb6b7"/><circle cx="9.5" cy="48.5" r="1" fill="#aeb6b7"/><circle cx="31.5" cy="13.5" r="1" fill="#aeb6b7"/><circle cx="31.5" cy="25.5" r="1" fill="#aeb6b7"/><circle cx="31.5" cy="37.5" r="1" fill="#aeb6b7"/><circle cx="31.5" cy="48.5" r="1" fill="#aeb6b7"/><path d="M11 4h21" stroke="#fff3f2" stroke-width="1.3"/><path d="M11 54h5v2h-5zm17 0h5v2h-5z" fill="#ed4f49"/><path d="M10 19h24" stroke="#fff" stroke-opacity=".8" stroke-width=".8"/></svg>`;
  return `<svg class="vehicle-art vehicle-art-bike" viewBox="0 0 34 62" aria-hidden="true">${defs}<ellipse cx="19" cy="37" rx="10" ry="23" fill="#000" opacity=".7" filter="url(#soft-shadow-${kind})"/><path d="M17 3q4 0 4 5v5l5 8 3 10v17q0 8-12 8T5 48V31l3-10 5-8V8q0-5 4-5Z" fill="#101519" stroke="#07090a" stroke-width="1.5"/><path d="M14 7q0-2 3-2t3 2v6h-6z" fill="#d8e6ed" stroke="#fff" stroke-width=".7"/><path d="M13 15h8l4 7-3 6H12l-3-6z" fill="url(#paint-${kind})" stroke="#9d5911" stroke-width="1"/><path d="M13 16h3v9h-5z" fill="#fff" opacity=".44"/><path d="M12 30h11l2 12H10z" fill="#202b31" stroke="#718089" stroke-width=".8"/><path d="M14 31h7v8h-7z" fill="url(#glass-${kind})" stroke="#b5c9d2" stroke-width=".65"/><path d="m10 23 4 3-4 3M24 23l-4 3 4 3" fill="none" stroke="#f6a73f" stroke-width="1.2"/><path d="M12 47h10l2 4H10z" fill="url(#paint-${kind})" stroke="#9d5911" stroke-width=".8"/><path d="M9 17 4 19m21-2 5 2" stroke="#c5cfd1" stroke-width="1.7" stroke-linecap="round"/><path d="M14 3h6M14 58h6" stroke="#ef4e48" stroke-width="2" stroke-linecap="round"/><path d="M15 29h5" stroke="#fff" stroke-opacity=".75" stroke-width=".8"/></svg>`;
}
function iconFor(kind: Kind, heading: number, selected: boolean) {
  const { color } = kindMeta[kind];
  return divIcon({
    className: `x1-vehicle-marker x1-vehicle-${kind}${selected ? " selected" : ""}`,
    html: `<span class="vehicle-marker-shell" style="--vehicle-color:${color};--vehicle-heading:${heading}deg" aria-hidden="true"><i class="vehicle-marker-halo"></i>${vehicleArt(kind, color)}</span>`,
    iconSize: [36, 46], iconAnchor: [18, 23],
  });
}

function FitFleet({ points }: { points: LatLngExpression[] }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    if (points.length > 1 && !fitted.current) {
      fitted.current = true;
      map.fitBounds(new LatLngBounds(points as [number, number][]), { padding: [88, 88], maxZoom: 12 });
    }
  }, [map, points]);
  return null;
}

function FollowVehicle({ vehicle, enabled }: { vehicle?: Vehicle; enabled: boolean }) {
  const map = useMap();
  const position = useRef<[number, number] | null>(null);
  const selectedVehicleId = vehicle?.id;
  useEffect(() => { position.current = vehicle ? [vehicle.position[1], vehicle.position[0]] : null; }, [vehicle]);
  useEffect(() => {
    if (!enabled || !selectedVehicleId) return;
    const timer = window.setInterval(() => {
      if (position.current) map.panTo(position.current, { animate: true, duration: 0.45 });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [enabled, map, selectedVehicleId]);
  return null;
}

function ResizeMap() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
  return null;
}

export function TripMap() {
  const shellRef = useRef<HTMLDivElement>(null);
  const [clock, setClock] = useState({ now: 0, elapsed: 0 });
  const simulationElapsed = useRef(0);
  const lastWallTime = useRef(0);
  const [speedFactor, setSpeedFactor] = useState(5);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>("BIKE-05");
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<Kind[]>(kinds);
  const [sectorFilter, setSectorFilter] = useState<string[]>(sectorNames);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showEnds, setShowEnds] = useState(false);
  const [showTrail, setShowTrail] = useState(false);
  const [showHeat, setShowHeat] = useState(false);
  const [follow, setFollow] = useState(false);
  const [history, setHistory] = useState<Record<string, [number, number][]>>({});
  const historyRef = useRef<Record<string, [number, number][]>>({});
  const tripCountersRef = useRef<Record<string, number>>({});
  const [notice, setNotice] = useState("");

  useEffect(() => {
    lastWallTime.current = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const deltaSeconds = Math.max(0, now - lastWallTime.current) / 1000;
      lastWallTime.current = now;
      simulationElapsed.current += deltaSeconds * speedFactor;
      setClock({ now, elapsed: simulationElapsed.current });
    }, 250);
    return () => window.clearInterval(timer);
  }, [speedFactor]);
  useEffect(() => {
    const sync = () => setIsFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (!filtersOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setFiltersOpen(false); };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [filtersOpen]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const elapsed = simulationElapsed.current;
      const next = { ...historyRef.current };
      for (const profile of fleetProfiles) {
        const route = routeByVehicle[profile.id];
        if (!route) continue;
        const initial = (seed(profile.id) % 8000 + 1000) / 10000;
        const routeSeconds = Math.max(20, route.distanceMeters / (profile.nominalSpeedKmh / 3.6));
        const laps = elapsed / routeSeconds + initial;
        const trip = Math.floor(laps);
        const previousTrip = tripCountersRef.current[profile.id] ?? 0;
        if (trip > previousTrip) {
          tripCountersRef.current[profile.id] = trip;
          const message = profile.type === "bus" ? "stop reached" : profile.type === "bike" ? "delivery complete · payment done" : "ride complete · payment done";
          setNotice(`${profile.id} · ${message} · synthetic trip ${trip}`);
          window.setTimeout(() => setNotice((current) => current.startsWith(profile.id) ? "" : current), 3800);
        }
        next[profile.id] = [...(next[profile.id] ?? []), sample(route, laps % 1, trip % 2 ? -1 : 1).point].slice(-24);
      }
      historyRef.current = next;
      setHistory(next);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const allPoints = useMemo(() => {
    const initialRoute = routeByVehicle["BIKE-05"] ?? Object.values(routeByVehicle)[0];
    return initialRoute.coordinates.map(([lon, lat]) => [lat, lon] as [number, number]);
  }, []);
  const elapsed = clock.elapsed;
  const fleet = useMemo(() => fleetProfiles.flatMap((profile) => {
    const route = routeByVehicle[profile.id];
    if (!route || route.coordinates.length < 2) return [];
    const initial = (seed(profile.id) % 8000 + 1000) / 10000;
    const routeSeconds = Math.max(20, route.distanceMeters / (profile.nominalSpeedKmh / 3.6));
    const laps = elapsed / routeSeconds + initial;
    const trip = Math.floor(laps);
    const progress = laps % 1;
    const direction: 1 | -1 = trip % 2 ? -1 : 1;
    const position = sample(route, progress, direction);
    const variation = Math.sin(elapsed * 0.21 + seed(profile.id) % 100) * 0.16;
    const stopping = Math.sin(elapsed * 0.035 + seed(profile.id) % 17) > 0.985;
    const speed = stopping ? 0 : Math.max(5, Math.round(profile.nominalSpeedKmh * (0.75 + variation)));
    const occurred = clock.now ? new Date(clock.now).toISOString() : "waiting for first simulated fix";
    return [{ ...profile, route, position: position.point, heading: position.heading, speed, progress, trip: trip + 1, sequence: Math.floor(elapsed) + seed(profile.id) % 97 + 1, history: history[profile.id] ?? [], eventAt: occurred, direction }];
  }), [elapsed, history, clock.now]);
  const selected = fleet.find((v) => v.id === selectedId);
  const filtered = fleet.filter((v) => kindFilter.includes(v.type) && sectorFilter.includes(v.sector) && `${v.id} ${v.driver} ${v.area}`.toLowerCase().includes(search.toLowerCase()));
  const activeRoute = selected ? (selected.direction === 1 ? selected.route.coordinates : [...selected.route.coordinates].reverse()).map(([lon, lat]) => [lat, lon] as [number, number]) : [];
  const activeOrigin = selected ? selected.direction === 1 ? selected.origin : selected.destination : "";
  const activeDestination = selected ? selected.direction === 1 ? selected.destination : selected.origin : "";
  const activeOriginPoint = selected ? selected.direction === 1 ? selected.route.origin : selected.route.destination : undefined;
  const activeDestinationPoint = selected ? selected.direction === 1 ? selected.route.destination : selected.route.origin : undefined;

  async function toggleFullscreen() {
    const shell = shellRef.current;
    if (!shell) return;
    if (document.fullscreenElement) await document.exitFullscreen(); else await shell.requestFullscreen();
  }
  function toggleList<T extends string>(items: T[], item: T, setter: (items: T[]) => void) {
    setter(items.includes(item) ? items.filter((x) => x !== item) : [...items, item]);
  }

  return <div ref={shellRef} className="trip-map-shell">
    <MapContainer center={[28.625, 77.228]} zoom={10} scrollWheelZoom className="trip-leaflet-map" zoomControl>
      <ResizeMap />
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
      <FitFleet points={allPoints} />
      <FollowVehicle vehicle={selected} enabled={follow} />
      {showHeat && filtered.map((v) => <CircleMarker key={`heat-${v.id}`} center={[v.position[1], v.position[0]]} radius={18} pathOptions={{ color: "#06c167", fillColor: "#06c167", fillOpacity: 0.11, weight: 1, opacity: 0.2 }} />)}
      {showTrail && filtered.map((v) => v.history.length > 1 && <Polyline key={`trail-${v.id}`} positions={v.history.map(([lon, lat]) => [lat, lon] as [number, number])} pathOptions={{ color: kindMeta[v.type].color, weight: 2, opacity: 0.4, dashArray: "3 5" }} />)}
      {showRoutes && selected && <Polyline positions={activeRoute} pathOptions={{ color: kindMeta[selected.type].color, weight: 4, opacity: 0.9 }} />}
      {showEnds && selected && activeOriginPoint && activeDestinationPoint && <><CircleMarker center={[activeOriginPoint[1], activeOriginPoint[0]]} radius={6} pathOptions={{ color: "#fff", fillColor: "#06c167", fillOpacity: 1 }}><Tooltip>Origin · {activeOrigin}</Tooltip></CircleMarker><CircleMarker center={[activeDestinationPoint[1], activeDestinationPoint[0]]} radius={6} pathOptions={{ color: "#fff", fillColor: "#f87171", fillOpacity: 1 }}><Tooltip>Destination · {activeDestination}</Tooltip></CircleMarker></>}
      {filtered.map((v) => <Marker key={v.id} position={[v.position[1], v.position[0]]} icon={iconFor(v.type, v.heading, selectedId === v.id)} zIndexOffset={selectedId === v.id ? 1000 : 0} eventHandlers={{ click: () => setSelectedId(v.id) }}>
        <Tooltip direction="top" offset={[0, -20]}><strong>{kindMeta[v.type].label} · {v.id}</strong><br />{v.driver} · {v.area}<br />{v.speed} km/h · seq {v.sequence}</Tooltip>
      </Marker>)}
    </MapContainer>
    <div className="map-top-overlay"><div className="map-overlay-actions"><Badge variant="success" className="map-live-badge"><span className="status-dot" /> {filtered.length} / 30 visible</Badge><Button variant="outline" size="sm" className="map-fullscreen-button" onClick={toggleFullscreen}>{isFullscreen ? <Shrink size={14} /> : <Expand size={14} />}<span className="map-fullscreen-label">{isFullscreen ? "Exit fullscreen" : "Fullscreen"}</span></Button></div></div>
    <div className="fleet-map-toolbar">
      <div className="fleet-map-actions">
        <button className={`fleet-filter-toggle ${filtersOpen ? "open" : ""}`} aria-expanded={filtersOpen} aria-controls="fleet-filter-menu" onClick={() => setFiltersOpen((value) => !value)}><SlidersHorizontal size={13} /> Filters <span className="filter-result-count">{filtered.length}/30</span><ChevronDown className={filtersOpen ? "rotated" : ""} size={13} /></button>
        <div className="fleet-map-buttons"><button className={showRoutes ? "active" : ""} onClick={() => setShowRoutes((v) => !v)}><Waypoints size={13} /> Route</button><button className={showTrail ? "active" : ""} onClick={() => setShowTrail((v) => !v)}><Circle size={13} /> Trails</button><button className={showHeat ? "active" : ""} onClick={() => setShowHeat((v) => !v)}>Density</button><button className={showEnds ? "active" : ""} onClick={() => setShowEnds((v) => !v)}>Endpoints</button><button className={follow ? "active" : ""} onClick={() => setFollow((v) => !v)}><LocateFixed size={13} /> Follow</button><select aria-label="Simulation speed" value={speedFactor} onChange={(e) => setSpeedFactor(Number(e.target.value))}><option value={1}>1× speed</option><option value={2}>2× speed</option><option value={5}>5× speed</option><option value={10}>10× speed</option></select></div>
      </div>
      {filtersOpen && <div className="fleet-filter-popover" id="fleet-filter-menu" aria-label="Fleet filters">
        <label className="fleet-search"><Search size={14} /><Input aria-label="Search vehicle, driver or area" placeholder="Find vehicle, driver, area" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
        <div className="fleet-filter-row"><span className="filter-caption">TYPE</span>{kinds.map((kind) => <button key={kind} aria-pressed={kindFilter.includes(kind)} className={`fleet-filter-chip ${kindFilter.includes(kind) ? "on" : ""}`} onClick={() => toggleList(kindFilter, kind, setKindFilter)}><i style={{ background: kindMeta[kind].color }} />{kindMeta[kind].label}</button>)}</div>
        <div className="fleet-filter-row sectors"><span className="filter-caption">ZONE</span>{sectorNames.map((sector) => <button key={sector} aria-pressed={sectorFilter.includes(sector)} className={`fleet-filter-chip ${sectorFilter.includes(sector) ? "on" : ""}`} onClick={() => toggleList(sectorFilter, sector, setSectorFilter)}>{sector.replace(" & ", "/")}</button>)}</div>
        <button className="fleet-filter-reset" onClick={() => { setSearch(""); setKindFilter(kinds); setSectorFilter(sectorNames); }}>Reset filters</button>
      </div>}
    </div>
    {selected && <div className="vehicle-inspector"><button className="inspector-close" onClick={() => setSelectedId(null)} aria-label="Close vehicle details">×</button><div className="inspector-title"><span className="inspector-vehicle-art" style={{ color: kindMeta[selected.type].color }} dangerouslySetInnerHTML={{ __html: vehicleArt(selected.type, kindMeta[selected.type].color) }} /><div><strong>{selected.id}</strong><small>{selected.driver} · {selected.area}</small></div><Badge variant="outline">SYNTHETIC</Badge></div><div className="inspector-grid"><span>Type<strong>{kindMeta[selected.type].label}</strong></span><span>Passengers<strong>{selected.passengers}</strong></span><span>Speed<strong>{selected.speed} km/h</strong></span><span>Nominal<strong>{selected.nominalSpeedKmh} km/h</strong></span><span>Heading<strong>{Math.round(selected.heading)}°</strong></span><span>Progress<strong>{Math.round(selected.progress * 100)}%</strong></span><span>Position<strong>{selected.position[1].toFixed(5)}, {selected.position[0].toFixed(5)}</strong></span><span>Sequence<strong>{selected.sequence}</strong></span><span>Trip<strong>{selected.trip}</strong></span><span>Distance travelled<strong>{(selected.progress * selected.route.distanceMeters / 1000).toFixed(1)} km</strong></span><span>Distance left<strong>{((1 - selected.progress) * selected.route.distanceMeters / 1000).toFixed(1)} km</strong></span><span>ETA · nominal<strong>{Math.ceil((1 - selected.progress) * selected.route.distanceMeters / (selected.nominalSpeedKmh / 3.6) / 60)} min</strong></span><span>Connection<strong>Connected · synthetic</strong></span><span>Event age<strong>≤ 250 ms · browser clock</strong></span><span>Recent fixes<strong>{selected.history.length} retained · synthetic</strong></span></div><div className="inspector-history"><strong>Recent synthetic fixes</strong>{selected.history.slice(-4).reverse().map(([lon, lat], index) => <span key={`${selected.id}-${index}`}>{lat.toFixed(5)}, {lon.toFixed(5)}</span>)}</div><div className="inspector-route"><span>{activeOrigin}</span><b>→</b><span>{activeDestination}</span></div><div className="inspector-foot">Event {selected.eventAt} · sequence {selected.sequence} · route {(selected.route.distanceMeters / 1000).toFixed(1)} km · OSRM road route</div></div>}
    {notice && <div className="fleet-arrival-toast">📍 {notice} · payment complete</div>}
    <div className="fleet-legend" aria-label="Fleet type legend">{kinds.map((k) => <span key={k}><i style={{ background: kindMeta[k].color }} />{fleet.filter((v) => v.type === k).length} {kindMeta[k].label.toLowerCase()}{fleet.filter((v) => v.type === k).length === 1 ? "" : "s"}</span>)}</div>
  </div>;
}
