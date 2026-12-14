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
  cab: { color: "#f4c542", label: "Cab" },
  auto: { color: "#06c167", label: "Auto" },
  bus: { color: "#60a5fa", label: "Bus" },
  bike: { color: "#bd7aff", label: "Bike" },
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
  const common = `fill="${color}" stroke="#101513" stroke-width="1.8" stroke-linejoin="round"`;
  if (kind === "cab") return `<svg class="vehicle-art vehicle-art-cab" viewBox="0 0 32 44" aria-hidden="true"><ellipse cx="16" cy="23" rx="13" ry="19" fill="#000" opacity=".5"/><path d="M10 5.2c1.2-2.2 2.7-3.2 6-3.2s4.8 1 6 3.2l4.2 7.1 2.2 5.4v17.1c0 2.3-1.8 4.2-4.1 4.2H7.7c-2.3 0-4.1-1.9-4.1-4.2V17.7l2.2-5.4L10 5.2Z" ${common}/><path d="m9.6 8.1 1.7-3.5c.5-1 1.5-1.6 2.6-1.6h4.2c1.1 0 2.1.6 2.6 1.6l1.7 3.5Z" fill="#202a2f" stroke="#75817b" stroke-width=".8"/><path d="M7.5 13.2c.5-1.2 1.5-1.9 2.8-1.9h11.4c1.3 0 2.3.7 2.8 1.9l1.4 3.5H6.1l1.4-3.5Z" fill="#b9ccd0" stroke="#f3f5f2" stroke-width=".8"/><path d="M7 19h18v7H7z" fill="#2c3837" stroke="#788883" stroke-width=".8"/><path d="M8.7 28h14.6v4.7H8.7z" fill="#b8c7c4" stroke="#edf1ee" stroke-width=".7"/><path d="M5 16h2.4v6H5zm19.6 0H27v6h-2.4z" fill="#dce4df"/><path d="M6 35h3v3H6zm17 0h3v3h-3z" fill="#e54b46"/><path d="M7 3.8 9.5 1M25 3.8 22.5 1" stroke="#202522" stroke-width="2.3" stroke-linecap="round"/></svg>`;
  if (kind === "auto") return `<svg class="vehicle-art vehicle-art-auto" viewBox="0 0 32 44" aria-hidden="true"><ellipse cx="16" cy="23" rx="13" ry="19" fill="#000" opacity=".5"/><path d="M10 4.5 16 2l6 2.5 5.2 8 1.3 5.1v17.5c0 2.4-1.8 4.1-4.2 4.1H7.7c-2.4 0-4.2-1.7-4.2-4.1V17.6l1.3-5.1 5.2-8Z" ${common}/><path d="M8.3 9.1 11 5h10l2.7 4.1v3.8H8.3z" fill="#182621" stroke="#8da799" stroke-width=".8"/><path d="M8.4 14.6h15.2l2.1 5.2v8H6.3v-8z" fill="#c3cfca" stroke="#f0f2ef" stroke-width=".8"/><path d="M10 16h12v8H10z" fill="#30443c" stroke="#779084" stroke-width=".7"/><path d="M6.3 29h19.4v4.6H6.3z" fill="#d5dcd7" stroke="#f7f7f4" stroke-width=".7"/><path d="M5 17h2.4v6H5zm19.6 0H27v6h-2.4z" fill="#f8e7a2"/><path d="M6 35h3v3H6zm17 0h3v3h-3z" fill="#e45148"/><path d="m8 5 3-2h10l3 2" fill="none" stroke="#d6e0da" stroke-width="1"/></svg>`;
  if (kind === "bus") return `<svg class="vehicle-art vehicle-art-bus" viewBox="0 0 36 46" aria-hidden="true"><ellipse cx="18" cy="24" rx="15" ry="20" fill="#000" opacity=".52"/><path d="M10 2.5h16c3.5 0 5.8 2.5 5.8 6v28c0 3.2-2.3 5.1-5.8 5.1H10c-3.5 0-5.8-1.9-5.8-5.1v-28c0-3.5 2.3-6 5.8-6Z" ${common}/><path d="M8.1 8c0-1.7 1.1-2.7 2.8-2.7h10.2v8.4H8.1zM23 5.3h2.8c1.7 0 2.8 1 2.8 2.7v5.7H23z" fill="#1d303a" stroke="#9eafb0" stroke-width=".8"/><path d="M8.1 15.9h7v12.3h-7zm8.4 0h7v12.3h-7zm8.4 0h4.7v12.3h-4.7z" fill="#324b55" stroke="#869795" stroke-width=".7"/><path d="M8 30h20v5H8z" fill="#d8e3e4" stroke="#fff" stroke-width=".8"/><path d="M5.5 13h2v6h-2zm21 0h4v6h-4z" fill="#f4e9ba"/><path d="M7 39h4v2H7zm18 0h4v2h-4z" fill="#e94d47"/><path d="M8 3.5h20" stroke="#f0f5f4" stroke-width="1.3" opacity=".9"/></svg>`;
  return `<svg class="vehicle-art vehicle-art-bike" viewBox="0 0 28 44" aria-hidden="true"><ellipse cx="14" cy="24" rx="10" ry="19" fill="#000" opacity=".5"/><path d="M14 1.5c3.2 0 5.1 2.3 5.1 5.2v8.6l4.1 8.2v9.8c0 4.6-3.8 8.1-9.2 8.1s-9.2-3.5-9.2-8.1v-9.8l4.1-8.2V6.7c0-2.9 1.9-5.2 5.1-5.2Z" fill="#17201c" stroke="#080b09" stroke-width="2"/><path d="M11 6.4c0-1.9 1.1-3.1 3-3.1s3 1.2 3 3.1v6.2h-6z" fill="#b8c5c1" stroke="#eef3ef" stroke-width=".8"/><path d="m10 14 4 2.8 4-2.8 2 6-2 8h-8l-2-8z" ${common}/><path d="M11 20h6l-1 5h-4z" fill="#303b38" stroke="#8c9b96" stroke-width=".7"/><path d="M12 33h4v3h-4z" fill="#dbe4df"/><path d="M12 2h4M12 42h4" stroke="#e64e49" stroke-width="2.2" stroke-linecap="round"/></svg>`;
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
      map.fitBounds(new LatLngBounds(points as [number, number][]), { padding: [62, 62], maxZoom: 12 });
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

export function TripMap() {
  const shellRef = useRef<HTMLDivElement>(null);
  const [clock, setClock] = useState({ now: 0, elapsed: 0 });
  const simulationElapsed = useRef(0);
  const lastWallTime = useRef(0);
  const [speedFactor, setSpeedFactor] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  const allPoints = useMemo(() => Object.values(routeByVehicle).flatMap((r) => r.coordinates.map(([lon, lat]) => [lat, lon] as [number, number])), []);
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
    <div className="map-top-overlay"><div className="map-tag"><strong>Delhi fleet · synthetic</strong>30 routes · 5 sectors · road geometry</div><div className="map-overlay-actions"><Badge variant="success" className="map-live-badge"><span className="status-dot" /> {filtered.length} / 30 visible</Badge><Button variant="outline" size="sm" className="map-fullscreen-button" onClick={toggleFullscreen}>{isFullscreen ? <Shrink size={14} /> : <Expand size={14} />}<span className="map-fullscreen-label">{isFullscreen ? "Exit fullscreen" : "Fullscreen"}</span></Button></div></div>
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
    <div className="map-route-caption">OSRM road routes · movement follows distance along each route · synthetic trip loops reverse on the same road path</div>
    <div className="fleet-legend" aria-label="Fleet type legend">{kinds.map((k) => <span key={k}><i style={{ background: kindMeta[k].color }} />{fleet.filter((v) => v.type === k).length} {kindMeta[k].label.toLowerCase()}{fleet.filter((v) => v.type === k).length === 1 ? "" : "s"}</span>)}</div>
  </div>;
}
