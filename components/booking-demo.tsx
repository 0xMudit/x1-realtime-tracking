"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { Activity, ArrowDownLeft, ArrowRight, Bike, BusFront, CarFront, Check, CircleHelp, Clock3, CreditCard, LocateFixed, MapPin, Menu, Navigation, Search, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import profiles from "@/components/fleet-profiles.json";

const DemoMap = dynamic(() => import("@/components/demo-map").then((mod) => mod.DemoMap), { ssr: false, loading: () => <div className="demo-map-loading">Loading live Delhi map…</div> });
type Point = [number, number];
type Stage = "search" | "assigned" | "arrived" | "ride" | "checkout" | "complete";
type VehicleKind = "cab" | "auto" | "bus" | "bike";
type Place = { point: Point; name: string; city?: string };
type Driver = { name: string; image: string; plate: string; rating: string; vehicle: string; phone: string };
type FleetVehicle = { id: string; type: VehicleKind; driver: string; position: Point; speedKmh: number };
type RouteMetrics = { key: string; distanceKm: number; durationMinutes: number; source: "OSRM road estimate" | "local estimate" };

declare global { interface Window { ethereum?: { request: (args: { method: string; params?: string[] }) => Promise<string | string[]> } } }
const DELHI: Point = [28.6328, 77.2197];
const DELHI_PLACES: Place[] = [
  { point: [28.6129, 77.2295], name: "India Gate, New Delhi", city: "Delhi" },
  { point: [28.6562, 77.241], name: "Red Fort, Old Delhi", city: "Delhi" },
  { point: [28.6431, 77.2197], name: "New Delhi Railway Station", city: "Delhi" },
  { point: DELHI, name: "Connaught Place, New Delhi", city: "Delhi" },
  { point: [28.6271, 77.2166], name: "Jantar Mantar, New Delhi", city: "Delhi" },
  { point: [28.6264, 77.2091], name: "Gurudwara Bangla Sahib, New Delhi", city: "Delhi" },
  { point: [28.6001, 77.2272], name: "Khan Market, New Delhi", city: "Delhi" },
  { point: [28.5931, 77.2197], name: "Lodhi Garden, New Delhi", city: "Delhi" },
  { point: [28.6517, 77.1909], name: "Karol Bagh, New Delhi", city: "Delhi" },
  { point: [28.6506, 77.2303], name: "Chandni Chowk, Old Delhi", city: "Delhi" },
  { point: [28.6233, 77.2433], name: "Pragati Maidan, New Delhi", city: "Delhi" },
  { point: [28.5672, 77.21], name: "AIIMS, New Delhi", city: "Delhi" },
  { point: [28.5562, 77.1], name: "Indira Gandhi International Airport, Delhi", city: "Delhi" },
];
const fallbackDriver: Driver = { name: "Aarav Sharma", image: "https://randomuser.me/api/portraits/men/75.jpg", plate: "DL 1C AB 4821", rating: "4.92", vehicle: "White Hyundai Aura", phone: "+91 98••• 42 810" };
const driverNames = ["Aarav Sharma", "Rohit Verma", "Vikram Singh", "Arjun Mehta", "Karan Yadav"];
const vehicleCards: { id: VehicleKind; title: string; baseFare: number; perKm: number; perMinute: number; bookingFee: number; cruiseKmh: number; icon: typeof CarFront; note: string }[] = [
  { id: "cab", title: "X1 Cab", baseFare: 55, perKm: 14, perMinute: 1.5, bookingFee: 12, cruiseKmh: 24, icon: CarFront, note: "Comfort · 4 seats" },
  { id: "auto", title: "X1 Auto", baseFare: 30, perKm: 10, perMinute: 1.2, bookingFee: 8, cruiseKmh: 20, icon: Navigation, note: "Quick · 3 seats" },
  { id: "bus", title: "X1 Shuttle", baseFare: 18, perKm: 5, perMinute: 0.6, bookingFee: 5, cruiseKmh: 22, icon: BusFront, note: "Shared · 8 seats" },
  { id: "bike", title: "X1 Bike", baseFare: 20, perKm: 7, perMinute: 0.5, bookingFee: 6, cruiseKmh: 28, icon: Bike, note: "Solo · 1 seat" },
];
const profileData = profiles as { id: string; driver: string; type: string }[];
const SERVICE_RADIUS_KM = 20;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function distanceKm(a: Point, b: Point) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(b[0] - a[0]), dLon = radians(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a[0])) * Math.cos(radians(b[0])) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function buildNearbyFleet(center: Point): FleetVehicle[] {
  const cosine = Math.max(0.35, Math.cos(center[0] * Math.PI / 180));
  return profileData.map((profile, index) => {
    const radiusKm = Math.sqrt((index + 1) / profileData.length) * 19.2;
    const angle = index * GOLDEN_ANGLE;
    const position: Point = [center[0] + Math.sin(angle) * radiusKm / 111.32, center[1] + Math.cos(angle) * radiusKm / (111.32 * cosine)];
    return { id: profile.id, type: profile.type as VehicleKind, driver: profile.driver, position, speedKmh: profile.type === "bike" ? 28 : profile.type === "auto" ? 20 : profile.type === "bus" ? 22 : 24 };
  });
}

function routeKey(a: Point, b: Point) { return [...a, ...b].map((part) => part.toFixed(5)).join(":"); }

function localPlaceMatches(query: string) {
  const normalized = query.toLocaleLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().replace(/\s+/g, " ");
  if (!normalized) return [];
  const terms = normalized.split(" ");
  return DELHI_PLACES.map((place) => {
    const name = place.name.toLocaleLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ");
    const score = name.includes(normalized) ? 100 : terms.filter((term) => name.includes(term)).length;
    return { place, score };
  }).filter((match) => match.score > 0).sort((a, b) => b.score - a.score).map((match) => match.place).slice(0, 5);
}

function localPlaceFor(query: string) {
  const normalized = query.toLocaleLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().replace(/\s+/g, " ");
  return DELHI_PLACES.find((place) => {
    const fullName = place.name.toLocaleLowerCase().replace(/[^a-z0-9 ]/g, " ").trim().replace(/\s+/g, " ");
    const primaryName = fullName.split(" new delhi")[0].split(" old delhi")[0].trim();
    return normalized === fullName || normalized === primaryName;
  });
}

function routeLine(a: Point, b: Point): Point[] {
  const steps = 22;
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps;
    const bend = Math.sin(t * Math.PI) * 0.006;
    return [a[0] + (b[0] - a[0]) * t + bend, a[1] + (b[1] - a[1]) * t - bend * 0.7] as Point;
  });
}
function interpolatePath(points: Point[], progress: number): Point {
  if (!points.length) return DELHI;
  const p = Math.max(0, Math.min(0.9999, progress)) * (points.length - 1);
  const i = Math.floor(p), t = p - i, a = points[i], b = points[Math.min(i + 1, points.length - 1)];
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function BookingDemo() {
  const [role, setRole] = useState<"passenger" | "driver" | "fleet">("passenger");
  const [stage, setStage] = useState<Stage>("search");
  const [pickup, setPickup] = useState<Place>({ point: DELHI, name: "Connaught Place, New Delhi", city: "Delhi" });
  const [destination, setDestination] = useState<Place | null>(null);
  const [pickupQuery, setPickupQuery] = useState("Connaught Place, New Delhi");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [vehicle, setVehicle] = useState<VehicleKind>("cab");
  const [activeField, setActiveField] = useState<"pickup" | "destination" | null>(null);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [suggestionsFor, setSuggestionsFor] = useState("");
  const [driver, setDriver] = useState<Driver>(fallbackDriver);
  const [assignedVehicleId, setAssignedVehicleId] = useState<string | null>(null);
  const [driverProgress, setDriverProgress] = useState(0);
  const [rideProgress, setRideProgress] = useState(0);
  const [wallet, setWallet] = useState("");
  const [notice, setNotice] = useState("Guest passenger · Delhi demo ready");
  const [showHeat, setShowHeat] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
  const [busy, setBusy] = useState(false);
  const [route, setRoute] = useState<Point[]>([]);
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);
  const [locationState, setLocationState] = useState<"requesting" | "located" | "denied" | "unavailable">("requesting");
  const [now, setNow] = useState(0);
  const debounce = useRef<number | undefined>(undefined);
  const locationRequested = useRef(false);
  const manualPickup = useRef(false);

  const selectedVehicle = vehicleCards.find((item) => item.id === vehicle)!;
  const fleet = useMemo(() => buildNearbyFleet(pickup.point), [pickup.point]);
  const nearbyFleet = fleet.filter((candidate) => distanceKm(candidate.position, pickup.point) <= SERVICE_RADIUS_KM);
  const serviceDistanceKm = destination ? distanceKm(pickup.point, destination.point) : 0;
  const currentRouteKey = destination ? routeKey(pickup.point, destination.point) : "";
  const estimatedDistanceKm = destination ? routeMetrics?.key === currentRouteKey ? routeMetrics.distanceKm : Math.max(0.6, serviceDistanceKm * 1.28) : 0;
  const estimatedDurationMinutes = destination ? routeMetrics?.key === currentRouteKey ? routeMetrics.durationMinutes : estimatedDistanceKm / 22 * 60 : 0;
  const quotes = useMemo(() => vehicleCards.map((option) => {
    const supply = nearbyFleet.filter((candidate) => candidate.type === option.id);
    const closest = [...supply].sort((a, b) => distanceKm(a.position, pickup.point) - distanceKm(b.position, pickup.point))[0];
    const localSupply = supply.filter((candidate) => distanceKm(candidate.position, pickup.point) <= 2).length;
    const demandMultiplier = Math.min(1.35, Math.max(1, 1 + (4 - localSupply) * 0.035));
    const baseAndDistance = option.baseFare + estimatedDistanceKm * option.perKm;
    const timeCharge = estimatedDurationMinutes * option.perMinute;
    const balanceAdjustment = (baseAndDistance + timeCharge) * (demandMultiplier - 1);
    const total = destination ? Math.round((baseAndDistance + timeCharge + balanceAdjustment + option.bookingFee) / 5) * 5 : null;
    const etaMinutes = closest ? Math.max(1, Math.ceil((distanceKm(closest.position, pickup.point) * 1.25 / option.cruiseKmh) * 60)) : null;
    return { ...option, count: supply.length, closest, etaMinutes, localSupply, demandMultiplier, baseAndDistance, timeCharge, balanceAdjustment, total };
  }), [nearbyFleet, pickup.point, estimatedDistanceKm, estimatedDurationMinutes, destination]);
  const selectedQuote = quotes.find((quote) => quote.id === vehicle)!;
  const fare = selectedQuote.total ?? selectedQuote.baseFare + selectedQuote.bookingFee;
  const driverOrigin = useMemo<Point>(() => nearbyFleet.find((candidate) => candidate.id === assignedVehicleId)?.position ?? pickup.point, [nearbyFleet, assignedVehicleId, pickup.point]);
  const tripRoute = useMemo(() => routeMetrics?.key === currentRouteKey && route.length > 1 ? route : destination ? routeLine(pickup.point, destination.point) : [], [routeMetrics, currentRouteKey, route, destination, pickup.point]);
  const movingDriver = stage === "ride" ? interpolatePath(tripRoute, rideProgress) : stage === "checkout" || stage === "complete" ? tripRoute.at(-1) ?? null : stage === "assigned" ? interpolatePath(routeLine(driverOrigin, pickup.point), driverProgress) : stage === "arrived" ? pickup.point : null;
  const activePolyline = useMemo(() => stage === "ride" || stage === "checkout" || stage === "complete" ? tripRoute : stage === "assigned" ? routeLine(driverOrigin, pickup.point) : [], [stage, tripRoute, driverOrigin, pickup.point]);
  const activePlaceQuery = activeField === "pickup" ? pickupQuery : destinationQuery;
  const visibleSuggestions = suggestionsFor === activePlaceQuery ? suggestions : [];

  const requestLocation = useCallback(() => {
    if (locationRequested.current) return;
    locationRequested.current = true;
    if (!navigator.geolocation) {
      setLocationState("unavailable");
      setNotice("Location is not available · Delhi is ready as a fallback pickup");
      return;
    }
    setLocationState("requesting");
    setNotice("Allow location access to pin your pickup · you can still choose a place manually");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const point: Point = [coords.latitude, coords.longitude];
      if (!manualPickup.current) {
        setPickup({ point, name: "Your current location" });
        setPickupQuery("Your current location");
        setNotice("Pickup pinned at your current location · choose a destination within 20 km");
      }
      setLocationState("located");
    }, () => {
      setLocationState("denied");
      setNotice("Location permission was not granted · Delhi is ready, or enter your pickup manually");
    }, { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 });
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(requestLocation, 0);
    return () => window.clearTimeout(timer);
  }, [requestLocation]);

  useEffect(() => {
    if (!activeField) return;
    const query = activeField === "pickup" ? pickupQuery : destinationQuery;
    if (query.trim().length < 3) return;
    window.clearTimeout(debounce.current);
    const controller = new AbortController();
    debounce.current = window.setTimeout(async () => {
      const localPlaces = localPlaceMatches(query);
      setSuggestions(localPlaces);
      setSuggestionsFor(query);
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      try {
        const params = new URLSearchParams({ q: query, limit: "8", lang: "en" });
        const response = await fetch(`https://photon.komoot.io/api/?${params}`, { signal: controller.signal });
        const result = await response.json() as { features?: { geometry: { coordinates: [number, number] }; properties: { name?: string; street?: string; city?: string; state?: string } }[] };
        const remotePlaces = (result.features ?? []).map((feature) => ({ point: [feature.geometry.coordinates[1], feature.geometry.coordinates[0]] as Point, name: [feature.properties.name, feature.properties.street, feature.properties.city].filter(Boolean).join(", "), city: feature.properties.city }));
        const merged = [...remotePlaces, ...localPlaces.filter((local) => !remotePlaces.some((remote) => distanceKm(remote.point, local.point) < 0.15))];
        setSuggestions(merged);
        setSuggestionsFor(query);
      } catch {
        // Keep local place suggestions available if the public geocoder times out.
      } finally { window.clearTimeout(timeout); }
    }, 260);
    return () => { window.clearTimeout(debounce.current); controller.abort(); };
  }, [activeField, pickupQuery, destinationQuery, pickup.point]);

  useEffect(() => {
    if (!destination) return;
    const key = routeKey(pickup.point, destination.point);
    const fallbackPoints = routeLine(pickup.point, destination.point);
    const fallbackDistanceKm = Math.max(0.6, distanceKm(pickup.point, destination.point) * 1.28);
    const fallbackMetrics: RouteMetrics = { key, distanceKm: fallbackDistanceKm, durationMinutes: Math.max(3, fallbackDistanceKm / 22 * 60), source: "local estimate" };
    const params = `${pickup.point[1]},${pickup.point[0]};${destination.point[1]},${destination.point[0]}`;
    let current = true;
    fetch(`https://router.project-osrm.org/route/v1/driving/${params}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(5000) })
      .then((res) => res.ok ? res.json() : Promise.reject())
      .then((data: { routes?: { distance?: number; duration?: number; geometry?: { coordinates?: [number, number][] } }[] }) => {
        if (!current) return;
        const selectedRoute = data.routes?.[0];
        const coords = selectedRoute?.geometry?.coordinates;
        if (coords?.length && selectedRoute?.distance && selectedRoute.duration) {
          setRoute(coords.map(([lon, lat]) => [lat, lon]));
          setRouteMetrics({ key, distanceKm: selectedRoute.distance / 1000, durationMinutes: selectedRoute.duration / 60, source: "OSRM road estimate" });
        } else {
          setRoute(fallbackPoints);
          setRouteMetrics(fallbackMetrics);
        }
      }).catch(() => {
        if (!current) return;
        setRoute(fallbackPoints);
        setRouteMetrics(fallbackMetrics);
      });
    return () => { current = false; };
  }, [pickup.point, destination]);

  useEffect(() => {
    if (stage !== "assigned") return;
    let progress = 0;
    const timer = window.setInterval(() => {
      progress = Math.min(1, progress + 0.055);
      setDriverProgress(progress);
      if (progress >= 1) {
        window.clearInterval(timer);
        setStage("arrived");
        setNotice(`${driver.name} has arrived · your driver is at the pickup`);
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, [stage, driver.name]);

  useEffect(() => {
    if (stage !== "ride") return;
    let progress = 0;
    const timer = window.setInterval(() => {
      progress = Math.min(1, progress + 0.018);
      setRideProgress(progress);
      if (progress >= 1) {
        window.clearInterval(timer);
        setStage("checkout");
        setNotice("You reached your destination · review your fare and check out");
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const selectSuggestion = useCallback((place: Place) => {
    if (activeField === "pickup") {
      manualPickup.current = true;
      setPickup(place); setPickupQuery(place.name); setDestination(null); setDestinationQuery(""); setLocationState("located");
    } else {
      const km = distanceKm(pickup.point, place.point);
      if (km > SERVICE_RADIUS_KM) { setNotice(`That destination is ${km.toFixed(1)} km away · choose a drop-off within ${SERVICE_RADIUS_KM} km`); return; }
      setDestination(place); setDestinationQuery(place.name);
    }
    setActiveField(null);
  }, [activeField, pickup.point]);

  async function resolvePlace(query: string): Promise<Place> {
    const localPlace = localPlaceFor(query);
    try {
      const response = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q: query, limit: "1", lang: "en" })}`, { signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error("Place search unavailable");
      const data = await response.json() as { features?: { geometry: { coordinates: [number, number] }; properties: { name?: string; city?: string } }[] };
      const first = data.features?.[0];
      if (first) return { point: [first.geometry.coordinates[1], first.geometry.coordinates[0]], name: [first.properties.name, first.properties.city].filter(Boolean).join(", ") || query, city: first.properties.city };
      if (localPlace) return localPlace;
    } catch {
      if (localPlace) return localPlace;
      throw new Error(`Place search timed out for “${query}”. Try a suggested Delhi place or check your connection.`);
    }
    throw new Error(`We couldn't find “${query}”. Choose a suggestion or try another place.`);
  }

  function useMyLocation() { manualPickup.current = false; locationRequested.current = false; requestLocation(); }

  async function bookRide(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const pickupPlace = pickupQuery.trim() === pickup.name ? pickup : await resolvePlace(pickupQuery);
      const destinationPlace = destinationQuery.trim() && destinationQuery.trim() === destination?.name ? destination : await resolvePlace(destinationQuery);
      const tripRadiusKm = distanceKm(pickupPlace.point, destinationPlace.point);
      if (tripRadiusKm > SERVICE_RADIUS_KM) {
        setDestination(null);
        setNotice(`Booking stopped · destination is ${tripRadiusKm.toFixed(1)} km from pickup; this demo serves trips up to ${SERVICE_RADIUS_KM} km`);
        return;
      }
      const matchedVehicle = buildNearbyFleet(pickupPlace.point).filter((candidate) => candidate.type === vehicle).sort((a, b) => distanceKm(a.position, pickupPlace.point) - distanceKm(b.position, pickupPlace.point))[0];
      if (!matchedVehicle) { setNotice(`No ${selectedVehicle.title} is available within ${SERVICE_RADIUS_KM} km · choose another ride type`); return; }
      setPickup(pickupPlace); setDestination(destinationPlace); setLocationState("located");
      manualPickup.current = true;
      setAssignedVehicleId(matchedVehicle.id);
      const nameIndex = Math.floor(Math.random() * driverNames.length);
      let chosenName = matchedVehicle.driver || driverNames[nameIndex];
      let image = `https://randomuser.me/api/portraits/men/${[75, 44, 22, 59, 82][nameIndex]}.jpg`;
      try {
        const response = await fetch("https://randomuser.me/api/?nat=in&gender=male&inc=name,picture&noinfo", { signal: AbortSignal.timeout(3500) });
        const random = await response.json() as { results?: { name?: { first?: string; last?: string }; picture?: { large?: string } }[] };
        if (random.results?.[0]) { image = random.results[0].picture?.large || image; const person = random.results[0].name; if (person?.first) chosenName = `${person.first} ${person.last ?? ""}`.trim(); }
      } catch { /* use local synthetic Indian name and portrait fallback */ }
      const syntheticDriver: Driver = { ...fallbackDriver, name: chosenName, image, plate: `DL ${1 + nameIndex}C ${String.fromCharCode(65 + nameIndex)}B ${4100 + ((now * 71 + nameIndex * 131) % 5899)}`, vehicle: vehicle === "cab" ? "White Hyundai Aura" : vehicle === "auto" ? "Green-yellow auto rickshaw" : vehicle === "bus" ? "Red 8-wheel shuttle" : "Black commuter motorcycle" };
      setDriver(syntheticDriver);
      setDriverProgress(0); setRideProgress(0);
      setStage("assigned"); setRole("passenger");
      setNotice(`${selectedVehicle.title} matched · ${chosenName} is heading to your pickup · ${routeMetrics?.key === routeKey(pickupPlace.point, destinationPlace.point) ? routeMetrics.source : "local route estimate"}`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not create booking · please try again"); }
    finally { setBusy(false); }
  }

  async function connectWallet() {
    if (!window.ethereum) { setNotice("No browser wallet found · continue as guest or install a Web3 wallet"); return; }
    try {
      const result = await window.ethereum.request({ method: "eth_requestAccounts" });
      const address = Array.isArray(result) ? result[0] : "";
      if (!address) throw new Error("No wallet account was selected");
      const message = `Sign in to X1 Kashmir demo\n\nWallet: ${address}\nPurpose: create a local demo session only\nNo ride payment or blockchain transaction will be made.`;
      await window.ethereum.request({ method: "personal_sign", params: [message, address] });
      setWallet(address); setNotice("Wallet signature received · demo session only; no ride payment or chain transaction");
    } catch { setNotice("Wallet connection was cancelled · guest demo is still available"); }
  }

  function beginRide() { setStage("ride"); setRideProgress(0); setNotice("Ride started · synthetic vehicle location is moving along the selected road route"); }
  function finishPayment() { setStage("complete"); setNotice("Payment complete · synthetic checkout receipt is ready"); }
  function resetDemo() { setStage("search"); setDestination(null); setDestinationQuery(""); setDriverProgress(0); setRideProgress(0); setRoute([]); setNotice("Guest passenger · Delhi demo ready"); setRole("passenger"); }

  const statusText: Record<Stage, string> = { search: "Choose pickup and destination", assigned: "Driver is on the way", arrived: "Driver is at pickup", ride: "Ride in progress", checkout: "Destination reached", complete: "Ride complete" };
  const eta = stage === "assigned" ? `${Math.max(1, Math.ceil((1 - driverProgress) * 12))} sec` : stage === "arrived" ? "At pickup" : stage === "ride" ? `${Math.max(1, Math.ceil((1 - rideProgress) * 15))} sec` : selectedQuote.etaMinutes ? `~${selectedQuote.etaMinutes} min nominal` : "Finding a nearby driver";

  return <div className={`dashboard demo-dashboard ${mobileNav ? "mobile-menu-open" : ""}`}>
    <aside className="sidebar demo-sidebar" aria-label="Primary navigation">
      <Link href="/#live" className="brand"><span className="brand-mark">X</span><span className="brand-copy"><span className="brand-name">X1 Kashmir</span><span className="brand-caption">Mobility demo</span></span></Link>
      <div className="nav-label">Workspace</div>
      <nav className="side-nav"><Link className="side-link" href="/#live"><MapPin /><span>Live tracking</span></Link><Link className="side-link active" href="/demo"><CarFront /><span>Ride demo</span></Link><Link className="side-link" href="/#capacity"><Activity /><span>Capacity lab</span></Link></nav>
      <div className="nav-label">Demo roles</div>
      <nav className="side-nav"><button className={`side-link ${role === "passenger" ? "active" : ""}`} onClick={() => setRole("passenger")}><UserRound /><span>Passenger</span></button><button className={`side-link ${role === "driver" ? "active" : ""}`} onClick={() => setRole("driver")}><Navigation /><span>Driver app</span></button><button className={`side-link ${role === "fleet" ? "active" : ""}`} onClick={() => setRole("fleet")}><BusFront /><span>Fleet operations</span></button></nav>
      <div className="sidebar-bottom"><span className="demo-guest-label"><ShieldCheck size={13} /> Synthetic demo</span><p>No real rides, customer data, payments or driver locations are used.</p></div>
    </aside>
    {mobileNav && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <main className="demo-main">
      <header className="demo-topbar"><button className="mobile-menu-toggle demo-mobile-menu" onClick={() => setMobileNav((open) => !open)} aria-label="Toggle navigation"><Menu size={19} /></button><div className="demo-brand-mobile"><span className="brand-mark">X</span><strong>X1 Kashmir</strong></div><div className="demo-breadcrumb"><Link href="/#live">Workspace</Link><ArrowRight size={13} /><strong>Ride demo</strong></div><div className="demo-top-actions"><span className="guest-pill"><span className="status-dot" /> {wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : "Guest session"}</span><button className="wallet-button" onClick={connectWallet}><Wallet size={14} />{wallet ? "Connect another wallet" : "Sign in with wallet"}</button></div></header>
      <div className="demo-body">
        <section className="demo-map-panel" aria-label="Live trip map">
          <DemoMap pickup={pickup.point} destination={destination?.point ?? null} fleetCenter={pickup.point} fleet={nearbyFleet} assignedVehicleId={stage === "search" ? null : assignedVehicleId} driver={movingDriver} route={activePolyline} stage={stage} showHeat={showHeat} vehicle={vehicle} pickupLabel={pickup.name} />
          <div className="demo-map-caption"><span className="status-dot" /> {locationState === "located" ? "Nearby fleet · 20 km around your pickup" : locationState === "requesting" ? "Requesting pickup location · Delhi fallback ready" : "Delhi fallback · select a pickup"}</div>
          <button className={`heat-toggle ${showHeat ? "on" : ""}`} onClick={() => setShowHeat((value) => !value)}><Activity size={14} /> Demand heat <span>{showHeat ? "ON" : "OFF"}</span></button>
          <div className="heat-legend"><i /> Low demand <i /> Busy <i /> High demand</div>
          {stage !== "search" && <div className="map-trip-status"><span className="status-dot" />{notice}</div>}
          <div className="passenger-map-label"><span className="passenger-dot"><UserRound size={13} /></span><span><strong>Passenger waiting</strong><small>{pickup.name}</small></span></div>
          <div className="map-vehicle-count"><i /> {stage === "search" ? `${nearbyFleet.length} vehicles · 20 km` : `${Math.max(0, nearbyFleet.length - 1)} available · 1 assigned`}</div>
          <div className="demo-attribution">Map data © OpenStreetMap</div>
        </section>
        <aside className="demo-control-panel">
          <div className="demo-panel-head"><div><div className="demo-kicker">X1 · RIDE SIMULATOR</div><h1>{role === "passenger" ? "Your ride, end to end." : role === "driver" ? "Driver console" : "Fleet operations"}</h1></div><button className="demo-help" aria-label="Demo information" title="Synthetic ride simulation"><CircleHelp size={16} /></button></div>
          <div className="role-tabs" aria-label="Select demo role"><button className={role === "passenger" ? "active" : ""} onClick={() => setRole("passenger")}><UserRound size={14} />Passenger</button><button className={role === "driver" ? "active" : ""} onClick={() => setRole("driver")}><Navigation size={14} />Driver</button><button className={role === "fleet" ? "active" : ""} onClick={() => setRole("fleet")}><BusFront size={14} />Fleet</button></div>
          <div className="demo-notice" role="status"><span className="status-dot" /><span>{notice}</span></div>

          {role === "passenger" && stage === "search" && <form className="booking-form" onSubmit={bookRide}>
            <div className="booking-route-fields">
              <label className="demo-place-field"><span className="route-point pickup-point" /><span><small>Pickup {locationState === "requesting" ? "· locating…" : locationState === "located" ? "· pinned" : "· Delhi fallback"}</small><Input value={pickupQuery} onFocus={() => setActiveField("pickup")} onChange={(event) => { manualPickup.current = true; setPickupQuery(event.target.value); setDestination(null); setDestinationQuery(""); }} placeholder="Choose pickup" /></span><button type="button" aria-label="Use my location" title="Use my location" onClick={useMyLocation}><LocateFixed size={16} /></button></label>
              <span className="route-dots" />
              <label className="demo-place-field"><span className="route-point destination-point" /><span><small>Destination · within {SERVICE_RADIUS_KM} km straight-line radius</small><Input value={destinationQuery} onFocus={() => setActiveField("destination")} onChange={(event) => { setDestinationQuery(event.target.value); setDestination(null); }} placeholder="Where to?" required /></span><Search size={16} />
                {activeField === "destination" && visibleSuggestions.length > 0 && <div className="place-suggestions">{visibleSuggestions.map((item, index) => { const km = distanceKm(pickup.point, item.point); const outside = km > SERVICE_RADIUS_KM; return <button type="button" disabled={outside} aria-disabled={outside} key={`${item.name}-${index}`} onMouseDown={(event) => event.preventDefault()} onClick={() => selectSuggestion(item)}><MapPin size={14} /><span><strong>{item.name}</strong><small>{outside ? `${km.toFixed(1)} km · outside service radius` : `${km.toFixed(1)} km away · ${item.city || "in range"}`}</small></span></button>; })}</div>}
              </label>
            </div>
            <div className="booking-section-heading"><span>Nearby ride offers</span><small>{destination ? `${estimatedDistanceKm.toFixed(1)} km road estimate` : `${nearbyFleet.length} vehicles in range`}</small></div>
            <div className="vehicle-choice-list">{quotes.map((item) => { const Icon = item.icon; return <button type="button" key={item.id} className={`vehicle-choice ${vehicle === item.id ? "selected" : ""}`} onClick={() => setVehicle(item.id)}><span className={`choice-icon choice-${item.id}`}><Icon size={19} /></span><span className="choice-copy"><strong>{item.title}</strong><small>{item.etaMinutes ? `${item.etaMinutes} min pickup · ` : "Nearby · "}{item.count} available · {item.note}</small></span><strong className="choice-fare">{item.total === null ? "—" : `₹${item.total}`}</strong><span className="choice-radio" /></button>; })}</div>
            {destination && <div className="fare-breakdown fare-detail-breakdown"><div><span>Fare estimate · {estimatedDistanceKm.toFixed(1)} km · {Math.ceil(estimatedDurationMinutes)} min</span><strong>₹{fare}</strong></div><small>Base ₹{selectedQuote.baseFare} · distance ₹{Math.round(estimatedDistanceKm * selectedQuote.perKm)} · time ₹{Math.round(estimatedDurationMinutes * selectedQuote.perMinute)}</small><small>Local balance ×{selectedQuote.demandMultiplier.toFixed(2)} · booking fee ₹{selectedQuote.bookingFee}</small><small>Tolls/taxes ₹0 modeled · {routeMetrics?.key === currentRouteKey ? routeMetrics.source : "road estimate loading"}</small></div>}
            <p className="fare-model-note">Illustrative X1 rates inspired by publicly described upfront fare inputs; not Uber’s private formula or actual market prices.</p>
            <Button className="book-ride-button" type="submit" disabled={busy || !destinationQuery.trim() || Boolean(destination && serviceDistanceKm > SERVICE_RADIUS_KM)}>{busy ? "Matching nearby drivers…" : <>Confirm {selectedVehicle.title} · {destination ? `₹${fare}` : "calculate estimate"} <ArrowRight size={16} /></>}</Button>
            <p className="booking-footnote"><ShieldCheck size={13} /> Guest booking · no account or payment required to try</p>
          </form>}

          {role === "passenger" && stage !== "search" && <div className="active-ride-card">
            <div className="ride-state-line"><span className={`ride-state-icon ${stage}`}><Check size={15} /></span><span><strong>{statusText[stage]}</strong><small>{stage === "assigned" ? `Driver arriving · ${eta}` : stage === "arrived" ? "Your driver is at the pickup point" : stage === "ride" ? `On the way · ${eta} remaining` : stage === "checkout" ? "Your destination is here" : "Receipt paid by demo wallet"}</small></span><span className="ride-status-pill">{stage === "complete" ? "DONE" : stage.toUpperCase()}</span></div>
            <div className="assigned-driver-card"><Image src={driver.image} alt={`Synthetic driver profile for ${driver.name}`} width={45} height={45} unoptimized referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.src = fallbackDriver.image; }} /><span className="driver-identity"><strong>{driver.name}</strong><small>★ {driver.rating} · Verified demo driver</small><small>{driver.vehicle}</small></span><span className="plate-number">{driver.plate}</span></div>
            <div className="driver-contact-row"><span><Clock3 size={14} /> {stage === "assigned" ? `Arriving in ${eta}` : stage === "arrived" ? "Waiting at pickup" : stage === "ride" ? `${Math.round(rideProgress * 100)}% complete` : stage === "complete" ? "Paid · receipt X1-0428" : "Trip complete"}</span><button onClick={() => setNotice(`Calling ${driver.name} · simulated call`)}><Activity size={14} /> Contact</button></div>
            <div className="ride-itinerary"><span className="route-point pickup-point" /><span><small>Pickup</small><strong>{pickup.name}</strong></span><span className="route-point destination-point" /><span><small>Destination</small><strong>{destination?.name}</strong></span></div>
            {stage === "assigned" && <div className="driver-progress"><div style={{ width: `${driverProgress * 100}%` }} /></div>}
            {stage === "ride" && <div className="driver-progress ride-progress"><div style={{ width: `${rideProgress * 100}%` }} /></div>}
            {stage === "arrived" && <div className="passenger-wait-card"><span className="standing-person">●</span><span><strong>You&apos;re at the pickup point</strong><small>Driver is at the door · verify the car and plate before starting</small></span><Check size={17} /></div>}
            {stage === "arrived" && <Button className="book-ride-button" onClick={beginRide}>Start ride <ArrowRight size={16} /></Button>}
            {stage === "ride" && <div className="ride-live-note"><span className="status-dot" /> Ride started by passenger · location updates every second</div>}
            {stage === "checkout" && <div className="checkout-summary"><div><span>Ride fare</span><strong>₹{fare}</strong></div><div><span>Payment method</span><strong><CreditCard size={14} /> Demo card · •••• 4242</strong></div><Button className="book-ride-button" onClick={finishPayment}>Pay ₹{fare} · Checkout <ArrowRight size={16} /></Button></div>}
            {stage === "complete" && <div className="complete-actions"><div className="receipt-check"><Check size={16} /> Payment complete · synthetic receipt X1-0428</div><Button className="book-ride-button" onClick={resetDemo}>Book another ride <ArrowRight size={16} /></Button></div>}
            <button className="cancel-ride-button" onClick={stage === "complete" ? resetDemo : () => { setStage("search"); setDestination(null); setDestinationQuery(""); setRoute([]); setNotice("Ride cancelled · no charge in demo"); }}> {stage === "complete" ? "Close ride" : "Cancel demo ride"}</button>
          </div>}

          {role === "driver" && <div className="driver-console">
            <div className="driver-profile-card"><Image src={driver.image} alt="Synthetic Indian driver portrait" width={45} height={45} unoptimized referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.src = fallbackDriver.image; }} /><div><small>DRIVER PROFILE · SYNTHETIC</small><strong>{driver.name}</strong><span>★ {driver.rating} · {driver.vehicle} · {driver.plate}</span></div><span className="online-badge"><i /> Online</span></div>
            <h2>{stage === "search" ? "No active trip" : statusText[stage]}</h2>
            {stage === "search" ? <div className="empty-driver-state"><CarFront size={28} /><strong>Ready for your next request</strong><span>Book as a passenger to send a ride request to this driver console.</span><Button variant="outline" onClick={() => setRole("passenger")}>Open passenger app</Button></div> : <><div className="driver-trip-card"><div><small>PASSENGER PICKUP</small><strong>{pickup.name}</strong></div><ArrowDownLeft size={16} /><div><small>DROP-OFF</small><strong>{destination?.name || "—"}</strong></div><div className="driver-trip-meta"><span>Ride fare</span><strong>₹{fare}</strong><span>Passenger</span><strong>Guest · verified for demo</strong></div></div><div className="driver-control-actions">{stage === "assigned" && <Button className="book-ride-button" onClick={() => { setDriverProgress(1); setStage("arrived"); setNotice("Driver arrived · passenger can start the trip"); }}>I have arrived</Button>}{stage === "arrived" && <div className="waiting-for-passenger"><Clock3 size={16} /> At pickup · waiting for passenger to start</div>}{stage === "ride" && <div className="ride-live-note"><span className="status-dot" /> Passenger started ride · {Math.round(rideProgress * 100)}% complete</div>}{stage === "checkout" && <div className="ride-live-note"><Check size={15} /> Destination reached · passenger checkout pending</div>}{stage === "complete" && <div className="receipt-check"><Check size={16} /> Trip complete · ₹{fare} settled in demo ledger</div>}</div></>}
            <p className="demo-disclaimer">Driver actions run in this browser session. This demo does not dispatch real vehicles or send messages.</p>
          </div>}

          {role === "fleet" && <div className="fleet-ops-panel"><div className="fleet-ops-status"><span className="status-dot" /> Delhi fleet simulation healthy <small>Updated just now</small></div><div className="fleet-ops-kpis"><div><span>Vehicles online</span><strong>30</strong><small>5 cabs · 5 autos · 5 buses · 15 bikes</small></div><div><span>Demand zones</span><strong>6</strong><small>Illustrative synthetic heat cells</small></div><div><span>Active demo trips</span><strong>{stage === "search" || stage === "complete" ? 0 : 1}</strong><small>Browser-local lifecycle</small></div><div><span>Pickup ETA</span><strong>{stage === "assigned" ? eta : stage === "arrived" ? "At pickup" : "—"}</strong><small>Simulated, not an SLA</small></div></div><div className="fleet-ops-trip"><div className="booking-section-heading"><span>Trip dispatch</span><small>{stage === "search" ? "No current booking" : statusText[stage]}</small></div><p>{stage === "search" ? "Create a passenger booking to see a driver assignment and trip lifecycle here." : `${driver.name} · ${driver.plate} · ${pickup.name} → ${destination?.name}`}</p><Button variant="outline" onClick={() => setRole("passenger")}>{stage === "search" ? "Create demo booking" : "View passenger trip"}</Button></div><div className="fleet-ops-events"><strong>Operations activity</strong><span><Check size={13} /> {stage === "search" ? "Fleet heartbeat · 30 synthetic vehicles" : `Trip ${stage} · ${driver.name}`}</span><span><Activity size={13} /> Heat map · demand data is illustrative</span><span><ShieldCheck size={13} /> Guest data · stored in browser memory only</span></div></div>}

          <div className="demo-panel-footer"><span><ShieldCheck size={13} /> Synthetic passenger and driver identities</span><span>1 second location cadence · simulated</span></div>
        </aside>
      </div>
    </main>
  </div>;
}
