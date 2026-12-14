"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { divIcon, LatLngBounds, LatLngExpression } from "leaflet";
import { ChevronDown, Circle, Expand, LocateFixed, LoaderCircle, MapPin, Search, Shrink, SlidersHorizontal, Waypoints, X } from "lucide-react";
import { Circle as RadiusCircle, CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import profiles from "./fleet-profiles.json";
import routes from "./delhi-fleet-routes.json";
import { buildFleetDispatch, makeSyntheticDispatch, type Coordinate, type FleetDispatch } from "./fleet-dispatch";

type Kind = "cab" | "auto" | "bus" | "bike";
type RouteData = { origin: [number, number]; destination: [number, number]; distanceMeters: number; durationSeconds: number; coordinates: [number, number][]; source: string };
type Profile = { id: string; type: Kind; sector: string; area: string; origin: string; destination: string; driver: string; nominalSpeedKmh: number; passengers: number };
type Vehicle = Profile & { position: [number, number]; heading: number; speed: number; progress: number; trip: number; sequence: number; route: RouteData; history: [number, number][]; eventAt: string; direction: 1 | -1 };
const fleetProfiles = profiles as Profile[];
const routeByVehicle = routes as unknown as Record<string, RouteData>;
const locationPinIcon = divIcon({ className: "x1-location-pin", html: `<svg viewBox="0 0 32 40" width="30" height="38" aria-hidden="true"><path d="M16 1C7.7 1 1 7.7 1 16c0 11 15 23 15 23s15-12 15-23C31 7.7 24.3 1 16 1Z" fill="#fff" stroke="#06c167" stroke-width="2.5"/><circle cx="16" cy="16" r="6" fill="#06c167"/></svg>`, iconSize: [30, 38], iconAnchor: [15, 37] });
const kinds: Kind[] = ["cab", "auto", "bus", "bike"];
const kindMeta: Record<Kind, { color: string; label: string }> = {
  cab: { color: "#eaf1f4", label: "Cab" },
  auto: { color: "#0b8f58", label: "Auto" },
  bus: { color: "#e53935", label: "Bus" },
  bike: { color: "#f39a26", label: "Bike" },
};
const sectorNames = [...new Set(fleetProfiles.map((v) => v.sector))];
const seed = (value: string) => [...value].reduce((sum, char) => ((sum * 31 + char.charCodeAt(0)) >>> 0), 7);
const initialProgress = (id: string, assigned = false) => assigned ? 0.015 : (seed(id) % 8000 + 1000) / 10000;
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
function vehicleArt(kind: Kind) {
  return `<img class="vehicle-art vehicle-art-${kind}" src="/vehicles/${kind}-3d.webp" alt="" draggable="false" />`;
}

function iconFor(kind: Kind, heading: number, selected: boolean) {
  const { color } = kindMeta[kind];
  return divIcon({
    className: `x1-vehicle-marker x1-vehicle-${kind}${selected ? " selected" : ""}`,
    html: `<span class="vehicle-marker-shell" style="--vehicle-color:${color};--vehicle-heading:${heading}deg" aria-hidden="true"><i class="vehicle-marker-halo"></i>${vehicleArt(kind)}</span>`,
    iconSize: [44, 50], iconAnchor: [22, 25],
  });
}

function FitFleet({ points }: { points: LatLngExpression[] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 1) {
      map.fitBounds(new LatLngBounds(points as [number, number][]), { padding: [96, 96], maxZoom: 13 });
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

function FocusVehicle({ vehicle, request }: { vehicle?: Vehicle; request: number }) {
  const map = useMap();
  const positionRef = useRef<[number, number] | null>(null);
  useEffect(() => { positionRef.current = vehicle?.position ?? null; }, [vehicle?.position]);
  useEffect(() => {
    const position = positionRef.current;
    if (!request || !position) return;
    map.flyTo([position[1], position[0]], Math.max(map.getZoom(), 14), { animate: true, duration: 0.6 });
  }, [map, request]);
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
  const [speedFactor, setSpeedFactor] = useState(2);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>("BIKE-05");
  const [search, setSearch] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(0);
  const [focusRequest, setFocusRequest] = useState(0);
  const [kindFilter, setKindFilter] = useState<Kind[]>(kinds);
  const [sectorFilter, setSectorFilter] = useState<string[]>(sectorNames);
  const [showRoutes, setShowRoutes] = useState(true);
  const [showEnds, setShowEnds] = useState(true);
  const [showTrail, setShowTrail] = useState(true);
  const [showHeat, setShowHeat] = useState(true);
  const [follow, setFollow] = useState(false);
  const [history, setHistory] = useState<Record<string, [number, number][]>>({});
  const historyRef = useRef<Record<string, [number, number][]>>({});
  const tripCountersRef = useRef<Record<string, number>>({});
  const [notice, setNotice] = useState("");
  const [dispatch, setDispatch] = useState<FleetDispatch | null>(null);
  const [city, setCity] = useState("Delhi");
  const [pickupText, setPickupText] = useState("");
  const [destinationText, setDestinationText] = useState("");
  const [currentPickup, setCurrentPickup] = useState<Coordinate | null>(null);
  const [useCurrentPickup, setUseCurrentPickup] = useState(false);
  const destinationInputRef = useRef<HTMLInputElement>(null);
  const [areaCenter, setAreaCenter] = useState<Coordinate>([77.228, 28.625]);
  const [locationStatus, setLocationStatus] = useState("Delhi demo · requesting location permission");
  const [locationBusy, setLocationBusy] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const activeRoutes = dispatch?.routes ?? routeByVehicle;
  const lastPhotonRequestAt = useRef(0);
  const locationResolvedRef = useRef(false);

  useEffect(() => {
    if (!navigator.geolocation) {
      const timer = window.setTimeout(() => setLocationStatus("Location unavailable · Delhi demo loaded"), 0);
      return () => window.clearTimeout(timer);
    }
    const permissionFallback = window.setTimeout(() => {
      if (!locationResolvedRef.current) setLocationStatus("Location permission is pending · Delhi demo remains available");
    }, 7_000);
    const onLocationDenied = () => {
      locationResolvedRef.current = true;
      window.clearTimeout(permissionFallback);
      setLocationStatus("Delhi demo loaded · enter a city or allow location");
    };
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      locationResolvedRef.current = true;
      window.clearTimeout(permissionFallback);
      const center: Coordinate = [coords.longitude, coords.latitude];
      setAreaCenter(center);
      setCity("Current location");
      setPickupText("Current location");
      setCurrentPickup(center);
      setUseCurrentPickup(true);
      setRequestOpen(true);
      setLocationStatus("Near your current location · 30 vehicles · 15 km service area");
      try {
        const nearby = await buildFleetDispatch(center, center, center, false);
        setDispatch(nearby);
      } catch {
        setDispatch(makeSyntheticDispatch(center, center, center, false));
      }
    }, onLocationDenied, { enableHighAccuracy: false, maximumAge: 120_000, timeout: 8_000 });
    return () => window.clearTimeout(permissionFallback);
  }, []);

  useEffect(() => {
    if (!requestOpen || !useCurrentPickup) return;
    const frame = window.requestAnimationFrame(() => destinationInputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [requestOpen, useCurrentPickup]);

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
        const route = activeRoutes[profile.id];
        if (!route) continue;
        const initial = initialProgress(profile.id, Boolean(dispatch?.assignedIds.includes(profile.id)));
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
  }, [activeRoutes, dispatch]);

  const allPoints = useMemo(() => {
    const points = Object.values(activeRoutes).flatMap((route) => [route.origin, route.destination]);
    if (dispatch?.assignedIds.length) points.push(dispatch.pickup, dispatch.destination);
    return points.map(([lon, lat]) => [lat, lon] as [number, number]);
  }, [activeRoutes, dispatch]);
  const activeProfiles = useMemo(() => fleetProfiles.map((profile) => ({
    ...profile,
    area: dispatch ? city : profile.area,
    origin: dispatch?.assignedIds.includes(profile.id) ? pickupText || "Customer pickup" : profile.origin,
    destination: dispatch?.assignedIds.includes(profile.id) ? destinationText || "Customer destination" : profile.destination,
    passengers: dispatch?.assignedIds.includes(profile.id) ? Math.max(1, profile.passengers) : profile.passengers,
  })), [dispatch, city, pickupText, destinationText]);
  const elapsed = clock.elapsed;
  const fleet = useMemo(() => activeProfiles.flatMap((profile) => {
    const route = activeRoutes[profile.id];
    if (!route || route.coordinates.length < 2) return [];
    const initial = initialProgress(profile.id, Boolean(dispatch?.assignedIds.includes(profile.id)));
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
  }), [elapsed, history, clock.now, activeRoutes, activeProfiles, dispatch]);
  const selected = fleet.find((v) => v.id === selectedId);
  const filtered = fleet.filter((v) => kindFilter.includes(v.type) && sectorFilter.includes(v.sector) && `${v.id} ${v.driver} ${v.area}`.toLowerCase().includes(search.toLowerCase()));
  const suggestions = search.trim() ? fleet.filter((v) => kindFilter.includes(v.type) && sectorFilter.includes(v.sector) && `${v.id} ${v.driver} ${v.area}`.toLowerCase().includes(search.toLowerCase())).slice(0, 6) : [];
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
  function chooseSuggestion(vehicle: Vehicle) {
    setSelectedId(vehicle.id);
    setSearch(vehicle.id);
    setSuggestionsOpen(false);
    setFocusRequest((request) => request + 1);
  }

  return <div ref={shellRef} className={`trip-map-shell${requestOpen ? " request-open" : ""}`}>
    <MapContainer center={[areaCenter[1], areaCenter[0]]} zoom={12} scrollWheelZoom className="trip-leaflet-map" zoomControl>
      <ResizeMap />
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />
      <FitFleet points={allPoints} />
      <FollowVehicle vehicle={selected} enabled={follow} />
      <FocusVehicle vehicle={selected} request={focusRequest} />
      <RadiusCircle center={[areaCenter[1], areaCenter[0]]} radius={15_000} pathOptions={{ color: "#06c167", weight: 1, opacity: 0.48, fillColor: "#06c167", fillOpacity: 0.025, dashArray: "5 7" }} />
      {dispatch?.assignedIds.length ? <RadiusCircle center={[dispatch.pickup[1], dispatch.pickup[0]]} radius={2_000} pathOptions={{ color: "#f2b84b", weight: 1, opacity: 0.8, fillColor: "#f2b84b", fillOpacity: 0.035, dashArray: "4 6" }} /> : null}
      {currentPickup && <Marker position={[currentPickup[1], currentPickup[0]]} icon={locationPinIcon}><Tooltip>Your location · pickup point</Tooltip></Marker>}
      {showHeat && filtered.map((v) => <CircleMarker key={`heat-${v.id}`} center={[v.position[1], v.position[0]]} radius={18} pathOptions={{ color: "#06c167", fillColor: "#06c167", fillOpacity: 0.11, weight: 1, opacity: 0.2 }} />)}
      {showTrail && filtered.map((v) => v.history.length > 1 && <Polyline key={`trail-${v.id}`} positions={v.history.map(([lon, lat]) => [lat, lon] as [number, number])} pathOptions={{ color: kindMeta[v.type].color, weight: 2, opacity: 0.4, dashArray: "3 5" }} />)}
      {showRoutes && selected && <Polyline positions={activeRoute} pathOptions={{ color: kindMeta[selected.type].color, weight: 4, opacity: 0.9 }} />}
      {showEnds && selected && activeOriginPoint && activeDestinationPoint && <><CircleMarker center={[activeOriginPoint[1], activeOriginPoint[0]]} radius={6} pathOptions={{ color: "#fff", fillColor: "#06c167", fillOpacity: 1 }}><Tooltip>Origin · {activeOrigin}</Tooltip></CircleMarker><CircleMarker center={[activeDestinationPoint[1], activeDestinationPoint[0]]} radius={6} pathOptions={{ color: "#fff", fillColor: "#f87171", fillOpacity: 1 }}><Tooltip>Destination · {activeDestination}</Tooltip></CircleMarker></>}
      {dispatch?.assignedIds.length ? <><CircleMarker center={[dispatch.pickup[1], dispatch.pickup[0]]} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#06c167", fillOpacity: 1 }}><Tooltip>Customer pickup · {pickupText || city}</Tooltip></CircleMarker><CircleMarker center={[dispatch.destination[1], dispatch.destination[0]]} radius={8} pathOptions={{ color: "#fff", weight: 2, fillColor: "#ef4444", fillOpacity: 1 }}><Tooltip>Customer destination · {destinationText}</Tooltip></CircleMarker></> : !currentPickup ? <CircleMarker center={[areaCenter[1], areaCenter[0]]} radius={7} pathOptions={{ color: "#fff", weight: 2, fillColor: "#3b82f6", fillOpacity: 1 }}><Tooltip>Fleet service area · {city}</Tooltip></CircleMarker> : null}
      {filtered.map((v) => <Marker key={v.id} position={[v.position[1], v.position[0]]} icon={iconFor(v.type, v.heading, selectedId === v.id || Boolean(dispatch?.assignedIds.includes(v.id)))} zIndexOffset={selectedId === v.id ? 1000 : 0} eventHandlers={{ click: () => setSelectedId(v.id) }}>
        <Tooltip direction="top" offset={[0, -20]}><strong>{kindMeta[v.type].label} · {v.id}</strong>{dispatch?.assignedIds.includes(v.id) && <><br />Customer assigned · approaching pickup</>}<br />{v.driver} · {v.area}<br />{v.speed} km/h · seq {v.sequence}</Tooltip>
      </Marker>)}
    </MapContainer>
    <div className="map-top-overlay"><div className="map-overlay-actions"><Badge variant="success" className="map-live-badge"><span className="status-dot" /> {filtered.length} / 30 visible</Badge><Button variant="outline" size="sm" className="map-fullscreen-button" onClick={toggleFullscreen}>{isFullscreen ? <Shrink size={14} /> : <Expand size={14} />}<span className="map-fullscreen-label">{isFullscreen ? "Exit fullscreen" : "Fullscreen"}</span></Button></div></div>
    <section className="service-request-panel" aria-label="Choose your trip area">
      <div className="service-request-head"><div><strong><MapPin size={13} /> {city} fleet</strong><small>{locationStatus}</small></div><button onClick={() => setRequestOpen((open) => !open)} aria-expanded={requestOpen} aria-label={requestOpen ? "Close trip planner" : "Open trip planner"}>{requestOpen ? <X size={15} /> : <span>Trip</span>}</button></div>
      {requestOpen && <form className="service-request-form" onSubmit={async (event) => {
        event.preventDefault();
        if (locationBusy) return;
        setLocationBusy(true);
        try {
          const photon = async (query: string, bias: Coordinate): Promise<{ point: Coordinate; label: string }> => {
            const waitMs = Math.max(0, 1050 - (Date.now() - lastPhotonRequestAt.current));
            if (waitMs) await new Promise((resolve) => window.setTimeout(resolve, waitMs));
            lastPhotonRequestAt.current = Date.now();
            const params = new URLSearchParams({ q: query, limit: "1", lat: String(bias[1]), lon: String(bias[0]), lang: "en" });
            const response = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: AbortSignal.timeout(9_000) });
            if (!response.ok) throw new Error(`Place search returned ${response.status}`);
            const data = await response.json() as { features?: { geometry?: { coordinates?: Coordinate }; properties?: { name?: string; city?: string; state?: string } }[] };
            const feature = data.features?.[0];
            if (!feature?.geometry?.coordinates) throw new Error(`No place found for “${query}”`);
            return { point: feature.geometry.coordinates, label: [feature.properties?.name, feature.properties?.city, feature.properties?.state].filter(Boolean).join(", ") || query };
          };
          const currentLocationSelected = city.trim().toLowerCase() === "current location";
          const requestedCity = currentLocationSelected ? "Your area" : city.trim() || "Delhi";
          let center = areaCenter;
          if (!currentLocationSelected && !pickupText.trim() && requestedCity.toLowerCase() !== "delhi") center = (await photon(requestedCity, areaCenter)).point;
          else if (!currentLocationSelected && !pickupText.trim() && requestedCity.toLowerCase() === "delhi") center = [77.228, 28.625];
          let pickup = center, destination = center;
          const hasBooking = Boolean((pickupText.trim() || useCurrentPickup) && destinationText.trim());
          if (useCurrentPickup && currentPickup) {
            pickup = currentPickup;
            center = currentPickup;
          } else if (pickupText.trim()) {
            pickup = (await photon(`${pickupText.trim()}${currentLocationSelected ? "" : `, ${requestedCity}`}`, center)).point;
            center = pickup;
          }
          if (destinationText.trim()) {
            destination = (await photon(`${destinationText.trim()}${currentLocationSelected ? "" : `, ${requestedCity}`}`, center)).point;
          }
          setCity(requestedCity);
          setAreaCenter(center);
          let nextDispatch: FleetDispatch;
          try {
            nextDispatch = await buildFleetDispatch(center, pickup, destination, hasBooking);
          } catch {
            nextDispatch = makeSyntheticDispatch(center, pickup, destination, hasBooking);
          }
          setDispatch(nextDispatch);
          setHistory({});
          historyRef.current = {};
          setLocationStatus(hasBooking ? `7 dispatched · 23 available · 15 km fleet radius` : `${requestedCity} · 30 vehicles within a 15 km radius`);
          setRequestOpen(false);
        } catch (error) {
          setLocationStatus(error instanceof Error ? error.message : "Could not update service area · check the place name");
        } finally {
          setLocationBusy(false);
        }
      }}>
        <label>City or area<Input value={city} onChange={(event) => { setCity(event.target.value); setUseCurrentPickup(false); setCurrentPickup(null); if (useCurrentPickup) setPickupText(""); }} placeholder="Delhi" /></label>
        <label>Pickup point<Input value={pickupText} onChange={(event) => { setPickupText(event.target.value); setUseCurrentPickup(false); setCurrentPickup(null); }} placeholder="e.g. India Gate" /></label>
        <label>Destination<Input ref={destinationInputRef} value={destinationText} onChange={(event) => setDestinationText(event.target.value)} placeholder="e.g. Connaught Place" /></label>
        <p className="service-request-note">Leave both trip points blank for a 30 vehicle service area. Add pickup and destination to assign 2 autos, 1 bike, 3 cabs, and 1 bus within 2 km. Locations are sent to Photon and OSRM demo services for search and routing.</p>
        <button className="service-request-submit" disabled={locationBusy}>{locationBusy ? <><LoaderCircle size={14} className="spin" /> Finding places and building routes…</> : "Update map and find vehicles"}</button>
      </form>}
    </section>
    <div className="fleet-map-toolbar">
      <div className="fleet-map-buttons"><button className={showRoutes ? "active" : ""} onClick={() => setShowRoutes((v) => !v)}><Waypoints size={13} /> Route</button><button className={showTrail ? "active" : ""} onClick={() => setShowTrail((v) => !v)}><Circle size={13} /> Trails</button><button className={showHeat ? "active" : ""} onClick={() => setShowHeat((v) => !v)}>Density</button><button className={showEnds ? "active" : ""} onClick={() => setShowEnds((v) => !v)}>Endpoints</button><button className={follow ? "active" : ""} onClick={() => setFollow((v) => !v)}><LocateFixed size={13} /> Follow</button><select aria-label="Simulation speed" value={speedFactor} onChange={(e) => setSpeedFactor(Number(e.target.value))}><option value={1}>1× speed</option><option value={2}>2× speed</option><option value={5}>5× speed</option><option value={10}>10× speed</option></select></div>
    </div>
    <div className="fleet-filter-control">
      <button className={`fleet-filter-toggle ${filtersOpen ? "open" : ""}`} aria-expanded={filtersOpen} aria-controls="fleet-filter-menu" onClick={() => setFiltersOpen((value) => !value)}><SlidersHorizontal size={13} /> Filters <span className="filter-result-count">{filtered.length}/30</span><ChevronDown className={filtersOpen ? "rotated" : ""} size={13} /></button>
      {filtersOpen && <div className="fleet-filter-popover" id="fleet-filter-menu" aria-label="Fleet filters">
        <div className="fleet-search-wrap">
          <label className="fleet-search"><Search size={14} /><Input role="combobox" aria-label="Search vehicle, driver or area" aria-autocomplete="list" aria-expanded={suggestionsOpen && Boolean(search.trim())} aria-controls="fleet-vehicle-suggestions" aria-activedescendant={suggestionsOpen && suggestions[activeSuggestionIndex] ? `fleet-suggestion-${suggestions[activeSuggestionIndex].id}` : undefined} placeholder="Find vehicle, driver, area" value={search} onFocus={() => setSuggestionsOpen(true)} onChange={(e) => { setSearch(e.target.value); setSuggestionsOpen(true); setActiveSuggestionIndex(0); }} onKeyDown={(event) => {
            if (event.key === "ArrowDown" && suggestions.length) { event.preventDefault(); setSuggestionsOpen(true); setActiveSuggestionIndex((index) => Math.min(index + 1, suggestions.length - 1)); }
            else if (event.key === "ArrowUp" && suggestions.length) { event.preventDefault(); setActiveSuggestionIndex((index) => Math.max(index - 1, 0)); }
            else if (event.key === "Enter" && suggestions[activeSuggestionIndex]) { event.preventDefault(); chooseSuggestion(suggestions[activeSuggestionIndex]); }
            else if (event.key === "Escape") setSuggestionsOpen(false);
          }} /></label>
          {suggestionsOpen && search.trim() && <div className="fleet-suggestions" id="fleet-vehicle-suggestions" role="listbox" aria-label="Matching vehicles">
            {suggestions.length ? suggestions.map((vehicle, index) => <button type="button" id={`fleet-suggestion-${vehicle.id}`} role="option" aria-selected={activeSuggestionIndex === index} className="fleet-suggestion" key={vehicle.id} onMouseDown={(event) => event.preventDefault()} onClick={() => chooseSuggestion(vehicle)}><i style={{ background: kindMeta[vehicle.type].color }} /><span><strong>{vehicle.id} · {kindMeta[vehicle.type].label}</strong><small>{vehicle.driver} · {vehicle.area}</small></span><small>{vehicle.speed} km/h</small></button>) : <div className="fleet-suggestion-empty">No vehicles match “{search}”</div>}
          </div>}
        </div>
        <div className="fleet-filter-row"><span className="filter-caption">TYPE</span>{kinds.map((kind) => <button key={kind} aria-pressed={kindFilter.includes(kind)} className={`fleet-filter-chip ${kindFilter.includes(kind) ? "on" : ""}`} onClick={() => toggleList(kindFilter, kind, setKindFilter)}><i style={{ background: kindMeta[kind].color }} />{kindMeta[kind].label}</button>)}</div>
        <div className="fleet-filter-row sectors"><span className="filter-caption">ZONE</span>{sectorNames.map((sector) => <button key={sector} aria-pressed={sectorFilter.includes(sector)} className={`fleet-filter-chip ${sectorFilter.includes(sector) ? "on" : ""}`} onClick={() => toggleList(sectorFilter, sector, setSectorFilter)}>{sector.replace(" & ", "/")}</button>)}</div>
        <button className="fleet-filter-reset" onClick={() => { setSearch(""); setSuggestionsOpen(false); setKindFilter(kinds); setSectorFilter(sectorNames); }}>Reset filters</button>
      </div>}
    </div>
    {notice && <div className="fleet-arrival-toast">📍 {notice} · payment complete</div>}
    {selected && <div className="vehicle-inspector"><button className="inspector-close" onClick={() => setSelectedId(null)} aria-label="Close vehicle details">×</button><div className="inspector-title"><span className="inspector-vehicle-art" style={{ color: kindMeta[selected.type].color }} dangerouslySetInnerHTML={{ __html: vehicleArt(selected.type) }} /><div><strong>{selected.id}</strong><small>{selected.driver} · {selected.area}</small></div><Badge variant="outline">SYNTHETIC</Badge></div><div className="inspector-grid"><span>Type<strong>{kindMeta[selected.type].label}</strong></span><span>Availability<strong>{dispatch?.assignedIds.includes(selected.id) ? "Assigned · en route" : "Available"}</strong></span><span>Passengers<strong>{selected.passengers}</strong></span><span>Speed<strong>{selected.speed} km/h</strong></span><span>Nominal<strong>{selected.nominalSpeedKmh} km/h</strong></span><span>Heading<strong>{Math.round(selected.heading)}°</strong></span><span>Progress<strong>{Math.round(selected.progress * 100)}%</strong></span><span>Position<strong>{selected.position[1].toFixed(5)}, {selected.position[0].toFixed(5)}</strong></span><span>Sequence<strong>{selected.sequence}</strong></span><span>Trip<strong>{selected.trip}</strong></span><span>Distance travelled<strong>{(selected.progress * selected.route.distanceMeters / 1000).toFixed(1)} km</strong></span><span>Distance left<strong>{((1 - selected.progress) * selected.route.distanceMeters / 1000).toFixed(1)} km</strong></span><span>ETA · nominal<strong>{Math.ceil((1 - selected.progress) * selected.route.distanceMeters / (selected.nominalSpeedKmh / 3.6) / 60)} min</strong></span><span>Event age<strong>≤ 250 ms · browser clock</strong></span></div><div className="inspector-history"><strong>Recent synthetic fixes</strong>{selected.history.slice(-4).reverse().map(([lon, lat], index) => <span key={`${selected.id}-${index}`}>{lat.toFixed(5)}, {lon.toFixed(5)}</span>)}</div><div className="inspector-route"><span>{activeOrigin}</span><b>→</b><span>{activeDestination}</span></div><div className="inspector-foot">Event {selected.eventAt} · sequence {selected.sequence} · route {(selected.route.distanceMeters / 1000).toFixed(1)} km · {selected.route.source}</div></div>}
    <div className="fleet-legend" aria-label="Fleet type legend">{kinds.map((k) => <span key={k}><i style={{ background: kindMeta[k].color }} />{fleet.filter((v) => v.type === k).length} {kindMeta[k].label.toLowerCase()}{fleet.filter((v) => v.type === k).length === 1 ? "" : "s"}</span>)}</div>
  </div>;
}
