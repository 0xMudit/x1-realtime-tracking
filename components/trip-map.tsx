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
  const defs = `<defs>
    <linearGradient id="body-${kind}" x1="0" y1="0" x2="1" y2="0.2"><stop stop-color="#20272b"/><stop offset=".13" stop-color="${color}"/><stop offset=".38" stop-color="#fff" stop-opacity=".82"/><stop offset=".58" stop-color="${color}"/><stop offset=".88" stop-color="${color}"/><stop offset="1" stop-color="#30383b"/></linearGradient>
    <linearGradient id="roof-${kind}" x1="0" y1="0" x2=".85" y2="1"><stop stop-color="#fff" stop-opacity=".92"/><stop offset=".42" stop-color="${color}"/><stop offset="1" stop-color="#626d70"/></linearGradient>
    <linearGradient id="glass-${kind}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#526b78"/><stop offset=".35" stop-color="#172832"/><stop offset=".72" stop-color="#0e171c"/><stop offset="1" stop-color="#42535b"/></linearGradient>
    <linearGradient id="shine-${kind}" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".82"/><stop offset=".48" stop-color="#d6f0fb" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="rubber-${kind}" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#080a0b"/><stop offset=".5" stop-color="#51595b"/><stop offset="1" stop-color="#090b0c"/></linearGradient>
    <filter id="shadow-${kind}" x="-60%" y="-35%" width="230%" height="210%"><feGaussianBlur stdDeviation="2"/></filter>
  </defs>`;
  if (kind === "cab") return `<svg class="vehicle-art vehicle-art-cab" viewBox="0 0 40 60" aria-hidden="true">${defs}
    <ellipse cx="22" cy="35" rx="14" ry="22" fill="#000" opacity=".7" filter="url(#shadow-${kind})"/>
    <path d="M9 10 13 5Q20 1 27 5L31 11 35 24 34 48Q33 54 27 55H13Q6 53 6 47V25Z" transform="translate(1.5 1.5)" fill="#070a0b" opacity=".72"/>
    <path d="M9 10 13 5Q20 1 27 5L31 11 35 24 34 48Q33 54 27 55H13Q6 53 6 47V25Z" fill="url(#body-${kind})" stroke="#c6d0d2" stroke-width="1"/>
    <path d="M13 7Q20 3 27 7L30 16H10Z" fill="url(#glass-${kind})" stroke="#aab7ba" stroke-width=".8"/>
    <path d="m13 8 5-2v8h-9z" fill="url(#shine-${kind})" opacity=".65"/>
    <path d="M10 18h20l2 7H8z" fill="url(#roof-${kind})" stroke="#dce3e4" stroke-width=".7"/>
    <path d="M10 27h20v11H10z" fill="url(#glass-${kind})" stroke="#aebabc" stroke-width=".8"/>
    <path d="M12 28h5v8h-5z" fill="url(#shine-${kind})" opacity=".6"/>
    <path d="M11 40h18l-2 8H13z" fill="url(#glass-${kind})" stroke="#879599" stroke-width=".8"/>
    <path d="M5 20h3v8H5zm27 0h3v8h-3z" fill="url(#rubber-${kind})" stroke="#101516" stroke-width=".6"/>
    <path d="M7 12 4 14m29-2 3 2" stroke="#d9e3e4" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M8 46h4v3H8zm20 0h4v3h-4z" fill="#e84b43" stroke="#ffd3c3" stroke-width=".5"/>
    <path d="M11 17h18M11 39h18" stroke="#fff" stroke-opacity=".75" stroke-width=".7"/>
    <path d="M17 19h6v2h-6z" fill="#d9e4e6" stroke="#8d999c" stroke-width=".5"/>
  </svg>`;
  if (kind === "auto") return `<svg class="vehicle-art vehicle-art-auto" viewBox="0 0 40 60" aria-hidden="true">${defs}
    <ellipse cx="21" cy="37" rx="15" ry="21" fill="#000" opacity=".72" filter="url(#shadow-${kind})"/>
    <path d="M10 20 14 12Q20 7 27 12L32 20 35 31V44L29 51H12L6 44V31Z" transform="translate(1.5 1.5)" fill="#050909" opacity=".72"/>
    <path d="M10 20 14 12Q20 7 27 12L32 20 35 31V44L29 51H12L6 44V31Z" fill="url(#body-${kind})" stroke="#14744d" stroke-width="1"/>
    <path d="M9 19 13 9Q20 3 28 9L32 19 30 25H10Z" fill="#e8b92d" stroke="#fff0a0" stroke-width="1"/>
    <path d="M12 18 15 10Q20 6 26 10L29 18v5H11Z" fill="url(#glass-${kind})" stroke="#f5df8e" stroke-width=".8"/>
    <path d="m14 17 3-6 4-2v10h-8z" fill="url(#shine-${kind})" opacity=".68"/>
    <path d="M10 26h20v14H10z" fill="#142a21" stroke="#c4ddc8" stroke-width=".8"/>
    <path d="M12 28h6v10h-6z" fill="url(#glass-${kind})"/>
    <path d="M20 27h8v12h-8z" fill="#07100d" stroke="#63927b" stroke-width=".6"/>
    <path d="M9 40h22v5H9z" fill="url(#roof-${kind})" stroke="#e9f0c8" stroke-width=".7"/>
    <path d="M5 28h3v9H5zm27 0h3v9h-3z" fill="url(#rubber-${kind})" stroke="#111" stroke-width=".5"/>
    <path d="M16 5h8" stroke="#fff7c8" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M8 21h4v3H8zm20 0h4v3h-4z" fill="#fff7dc" stroke="#8b6e1c" stroke-width=".5"/>
    <path d="M10 47h5v3h-5zm15 0h5v3h-5z" fill="#e64b3f" stroke="#ffb6a3" stroke-width=".5"/>
    <path d="M10 25h20M10 40h20" stroke="#fff" stroke-opacity=".72" stroke-width=".7"/>
    <path d="M16 52h8l2 4h-12z" fill="url(#rubber-${kind})" stroke="#8e9994" stroke-width=".6"/>
  </svg>`;
  if (kind === "bus") return `<svg class="vehicle-art vehicle-art-bus" viewBox="0 0 44 62" aria-hidden="true">${defs}
    <ellipse cx="24" cy="36" rx="18" ry="24" fill="#000" opacity=".72" filter="url(#shadow-${kind})"/>
    <path d="M10 5h24q6 0 6 7v40q0 7-7 7H11q-7 0-7-7V12q0-7 6-7Z" transform="translate(1.5 1.5)" fill="#080909" opacity=".72"/>
    <path d="M10 5h24q6 0 6 7v40q0 7-7 7H11q-7 0-7-7V12q0-7 6-7Z" fill="url(#body-${kind})" stroke="#a11c1b" stroke-width="1.2"/>
    <path d="M9 12q0-4 5-4h14v10H8z" fill="url(#glass-${kind})" stroke="#f2bdb8" stroke-width=".8"/>
    <path d="M30 8h3q4 0 4 4v6H30z" fill="url(#glass-${kind})" stroke="#f2bdb8" stroke-width=".7"/>
    <path d="m10 12 7-3v7H9z" fill="url(#shine-${kind})" opacity=".6"/>
    <path d="M8 21h8v12H8zm10 0h8v12h-8zm10 0h8v12h-8z" fill="url(#glass-${kind})" stroke="#f1aaa4" stroke-width=".7"/>
    <path d="M9 22h3v9H9zm10 0h3v9h-3zm10 0h3v9h-3z" fill="url(#shine-${kind})" opacity=".5"/>
    <path d="M8 35h28v7H8z" fill="url(#roof-${kind})" stroke="#fff0ed" stroke-width=".7"/>
    <path d="M10 45h24v4H10z" fill="#851a1b" stroke="#ec8d87" stroke-width=".6"/>
    <path d="M3 11h5v7H3zm33 0h5v7h-5zM3 22h5v7H3zm33 0h5v7h-5zM3 33h5v7H3zm33 0h5v7h-5zM3 44h5v7H3zm33 0h5v7h-5z" fill="url(#rubber-${kind})" stroke="#111" stroke-width=".5"/>
    <path d="M5 12h2v4H5zm0 11h2v4H5zm0 11h2v4H5zm0 11h2v4H5zm32-33h2v4h-2zm0 11h2v4h-2zm0 11h2v4h-2zm0 11h2v4h-2z" fill="#899496" stroke="#d2d7d8" stroke-width=".45"/>
    <path d="M10 5h24" stroke="#ffe5e2" stroke-width="1.2"/>
    <path d="M10 54h5v2h-5zm19 0h5v2h-5z" fill="#ee463c" stroke="#ffd2c7" stroke-width=".5"/>
    <path d="M8 19h28" stroke="#fff" stroke-opacity=".7" stroke-width=".7"/>
  </svg>`;
  return `<svg class="vehicle-art vehicle-art-bike" viewBox="0 0 34 62" aria-hidden="true">${defs}
    <ellipse cx="19" cy="36" rx="11" ry="24" fill="#000" opacity=".72" filter="url(#shadow-${kind})"/>
    <path d="M17 3q4 0 4 5v6l5 8 3 10v15q0 9-12 9T5 47V32l3-10 5-8V8q0-5 4-5Z" fill="#111719" stroke="#070909" stroke-width="1.4"/>
    <path d="M14 7q0-2 3-2t3 2v6h-6z" fill="url(#glass-${kind})" stroke="#dce6e8" stroke-width=".6"/>
    <path d="M12 16h10l4 7-4 7H12l-4-7z" fill="url(#body-${kind})" stroke="#a35e16" stroke-width=".8"/>
    <path d="M13 17h4v10h-6z" fill="url(#shine-${kind})" opacity=".65"/>
    <path d="M12 32h11l2 10H10z" fill="url(#glass-${kind})" stroke="#87979d" stroke-width=".7"/>
    <path d="M14 33h7v7h-7z" fill="url(#shine-${kind})" opacity=".4"/>
    <path d="M11 45h12l2 5H9z" fill="url(#body-${kind})" stroke="#a35e16" stroke-width=".7"/>
    <path d="M9 18 4 20m21-2 5 2" stroke="#c9d3d5" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M14 3h6M14 58h6" stroke="#f04c43" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M15 31h5" stroke="#fff" stroke-opacity=".7" stroke-width=".7"/>
  </svg>`;
}function iconFor(kind: Kind, heading: number, selected: boolean) {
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
