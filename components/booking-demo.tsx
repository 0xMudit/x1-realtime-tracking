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
type VehicleKind = "cab" | "auto" | "bike";
type Place = { point: Point; name: string; city?: string };
type Driver = { name: string; image: string; plate: string; rating: string; vehicle: string; phone: string };

declare global { interface Window { ethereum?: { request: (args: { method: string; params?: string[] }) => Promise<string | string[]> } } }
const DELHI: Point = [28.6328, 77.2197];
const fallbackDriver: Driver = { name: "Aarav Sharma", image: "https://randomuser.me/api/portraits/men/75.jpg", plate: "DL 1C AB 4821", rating: "4.92", vehicle: "White Hyundai Aura", phone: "+91 98••• 42 810" };
const driverNames = ["Aarav Sharma", "Rohit Verma", "Vikram Singh", "Arjun Mehta", "Karan Yadav"];
const vehicleCards: { id: VehicleKind; title: string; time: string; price: number; icon: typeof CarFront; note: string }[] = [
  { id: "cab", title: "X1 Cab", time: "4 min", price: 248, icon: CarFront, note: "Comfort · 4 seats" },
  { id: "auto", title: "X1 Auto", time: "3 min", price: 116, icon: Navigation, note: "Quick · 3 seats" },
  { id: "bike", title: "X1 Bike", time: "2 min", price: 82, icon: Bike, note: "Solo · 1 seat" },
];
const profileData = profiles as { id: string; driver: string; type: string }[];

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
  const [pickup, setPickup] = useState<Place>({ point: DELHI, name: "Connaught Place, New Delhi" });
  const [destination, setDestination] = useState<Place | null>(null);
  const [pickupQuery, setPickupQuery] = useState("Connaught Place, New Delhi");
  const [destinationQuery, setDestinationQuery] = useState("");
  const [vehicle, setVehicle] = useState<VehicleKind>("cab");
  const [activeField, setActiveField] = useState<"pickup" | "destination" | null>(null);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [suggestionsFor, setSuggestionsFor] = useState("");
  const [driver, setDriver] = useState<Driver>(fallbackDriver);
  const [driverProgress, setDriverProgress] = useState(0);
  const [rideProgress, setRideProgress] = useState(0);
  const [wallet, setWallet] = useState("");
  const [notice, setNotice] = useState("Guest passenger · Delhi demo ready");
  const [showHeat, setShowHeat] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
  const [busy, setBusy] = useState(false);
  const [route, setRoute] = useState<Point[]>([]);
  const [now, setNow] = useState(0);
  const debounce = useRef<number | undefined>(undefined);

  const selectedVehicle = vehicleCards.find((item) => item.id === vehicle)!;
  const fare = useMemo(() => {
    if (!destination) return selectedVehicle.price;
    const dx = (destination.point[1] - pickup.point[1]) * 85;
    const dy = (destination.point[0] - pickup.point[0]) * 111;
    const km = Math.max(1.2, Math.sqrt(dx * dx + dy * dy));
    return Math.round((selectedVehicle.price + km * (vehicle === "cab" ? 21 : vehicle === "auto" ? 11 : 7)) / 5) * 5;
  }, [destination, pickup, selectedVehicle, vehicle]);
  const driverIndex = Math.max(0, profileData.findIndex((profile) => profile.type === vehicle));
  const driverOrigin = useMemo<Point>(() => [pickup.point[0] + 0.006 + (driverIndex % 3) * 0.002, pickup.point[1] - 0.012 - (driverIndex % 4) * 0.002], [pickup.point, driverIndex]);
  const movingDriver = stage === "ride" ? interpolatePath(route, rideProgress) : stage === "assigned" ? interpolatePath(routeLine(driverOrigin, pickup.point), driverProgress) : stage === "arrived" ? pickup.point : null;
  const activePolyline = useMemo(() => stage === "ride" ? route : stage === "assigned" ? routeLine(driverOrigin, pickup.point) : [], [stage, route, driverOrigin, pickup.point]);
  const activePlaceQuery = activeField === "pickup" ? pickupQuery : destinationQuery;
  const visibleSuggestions = suggestionsFor === activePlaceQuery ? suggestions : [];

  useEffect(() => {
    if (!activeField) return;
    const query = activeField === "pickup" ? pickupQuery : destinationQuery;
    if (query.trim().length < 3) return;
    window.clearTimeout(debounce.current);
    debounce.current = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, limit: "5", lat: String(pickup.point[0]), lon: String(pickup.point[1]), lang: "en" });
        const response = await fetch(`https://photon.komoot.io/api/?${params}`);
        const result = await response.json() as { features?: { geometry: { coordinates: [number, number] }; properties: { name?: string; street?: string; city?: string; state?: string } }[] };
        setSuggestions((result.features ?? []).map((feature) => ({ point: [feature.geometry.coordinates[1], feature.geometry.coordinates[0]], name: [feature.properties.name, feature.properties.street, feature.properties.city].filter(Boolean).join(", "), city: feature.properties.city })));
        setSuggestionsFor(query);
      } catch { setSuggestions([]); setSuggestionsFor(query); }
    }, 260);
    return () => window.clearTimeout(debounce.current);
  }, [activeField, pickupQuery, destinationQuery, pickup.point]);

  useEffect(() => {
    if (!destination) return;
    const points = routeLine(pickup.point, destination.point);
    const params = `${pickup.point[1]},${pickup.point[0]};${destination.point[1]},${destination.point[0]}`;
    fetch(`https://router.project-osrm.org/route/v1/driving/${params}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(5000) })
      .then((res) => res.ok ? res.json() : Promise.reject())
      .then((data: { routes?: { geometry?: { coordinates?: [number, number][] } }[] }) => {
        const coords = data.routes?.[0]?.geometry?.coordinates;
        if (coords?.length) setRoute(coords.map(([lon, lat]) => [lat, lon])); else setRoute(points);
      }).catch(() => setRoute(points));
  }, [pickup, destination]);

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
    if (activeField === "pickup") { setPickup(place); setPickupQuery(place.name); }
    else { setDestination(place); setDestinationQuery(place.name); }
    setActiveField(null);
  }, [activeField]);

  async function resolvePlace(query: string, fallback: Point): Promise<Place> {
    const response = await fetch(`https://photon.komoot.io/api/?${new URLSearchParams({ q: query, limit: "1", lat: String(fallback[0]), lon: String(fallback[1]), lang: "en" })}`, { signal: AbortSignal.timeout(5000) });
    const data = await response.json() as { features?: { geometry: { coordinates: [number, number] }; properties: { name?: string; city?: string } }[] };
    const first = data.features?.[0];
    if (!first) throw new Error(`We couldn't find “${query}”. Choose a suggestion or try another place.`);
    return { point: [first.geometry.coordinates[1], first.geometry.coordinates[0]], name: [first.properties.name, first.properties.city].filter(Boolean).join(", ") || query, city: first.properties.city };
  }

  async function useMyLocation() {
    if (!navigator.geolocation) { setNotice("Location is unavailable in this browser · using Delhi demo"); return; }
    setNotice("Waiting for location permission…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const point: Point = [coords.latitude, coords.longitude];
      const place = { point, name: "Current location" };
      setPickup(place); setPickupQuery(place.name); setNotice("Pickup pinned · enter a destination to find a ride");
    }, () => setNotice("Location permission was not granted · set your pickup manually"), { maximumAge: 60_000, timeout: 8_000 });
  }

  async function bookRide(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const pickupPlace = pickupQuery.trim() === pickup.name ? pickup : await resolvePlace(pickupQuery, pickup.point);
      const destinationPlace = destinationQuery.trim() && destinationQuery.trim() === destination?.name ? destination : await resolvePlace(destinationQuery, pickupPlace.point);
      setPickup(pickupPlace); setDestination(destinationPlace);
      const nameIndex = Math.floor(Math.random() * driverNames.length);
      let chosenName = driverNames[nameIndex];
      let image = `https://randomuser.me/api/portraits/men/${[75, 44, 22, 59, 82][nameIndex]}.jpg`;
      try {
        const response = await fetch("https://randomuser.me/api/?nat=in&gender=male&inc=name,picture&noinfo", { signal: AbortSignal.timeout(3500) });
        const random = await response.json() as { results?: { name?: { first?: string; last?: string }; picture?: { large?: string } }[] };
        if (random.results?.[0]) { image = random.results[0].picture?.large || image; const person = random.results[0].name; if (person?.first) chosenName = `${person.first} ${person.last ?? ""}`.trim(); }
      } catch { /* use local synthetic Indian name and portrait fallback */ }
      const syntheticDriver: Driver = { ...fallbackDriver, name: chosenName, image, plate: `DL ${1 + nameIndex}C ${String.fromCharCode(65 + nameIndex)}B ${4100 + ((now * 71 + nameIndex * 131) % 5899)}`, vehicle: vehicle === "cab" ? "White Hyundai Aura" : vehicle === "auto" ? "Green-yellow auto rickshaw" : "Black commuter motorcycle" };
      setDriver(syntheticDriver);
      setDriverProgress(0); setRideProgress(0);
      setRoute(routeLine(pickupPlace.point, destinationPlace.point));
      setStage("assigned"); setRole("passenger");
      setNotice(`Ride confirmed · ${vehicleCards.find((item) => item.id === vehicle)?.title} ${"RIDE-" + (1000 + now)}`);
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
  const eta = stage === "assigned" ? `${Math.max(1, Math.ceil((1 - driverProgress) * 12))} sec` : stage === "arrived" ? "At pickup" : stage === "ride" ? `${Math.max(1, Math.ceil((1 - rideProgress) * 15))} sec` : selectedVehicle.time;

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
          <DemoMap pickup={pickup.point} destination={destination?.point ?? null} fleetCenter={pickup.point} driver={movingDriver} route={activePolyline} stage={stage} showHeat={showHeat} vehicle={vehicle} />
          <div className="demo-map-caption"><span className="status-dot" /> Delhi synthetic mobility · {stage === "search" ? "30 vehicles online" : statusText[stage]}</div>
          <button className={`heat-toggle ${showHeat ? "on" : ""}`} onClick={() => setShowHeat((value) => !value)}><Activity size={14} /> Demand heat <span>{showHeat ? "ON" : "OFF"}</span></button>
          <div className="heat-legend"><i /> Low demand <i /> Busy <i /> High demand</div>
          {stage !== "search" && <div className="map-trip-status"><span className="status-dot" />{notice}</div>}
          <div className="passenger-map-label"><span className="passenger-dot"><UserRound size={13} /></span><span><strong>Passenger waiting</strong><small>{pickup.name}</small></span></div>
          <div className="map-vehicle-count"><i /> {stage === "search" || stage === "complete" ? "30 available nearby" : "29 available · 1 assigned"}</div>
          <div className="demo-attribution">Map data © OpenStreetMap</div>
        </section>
        <aside className="demo-control-panel">
          <div className="demo-panel-head"><div><div className="demo-kicker">X1 · RIDE SIMULATOR</div><h1>{role === "passenger" ? "Your ride, end to end." : role === "driver" ? "Driver console" : "Fleet operations"}</h1></div><button className="demo-help" aria-label="Demo information" title="Synthetic ride simulation"><CircleHelp size={16} /></button></div>
          <div className="role-tabs" aria-label="Select demo role"><button className={role === "passenger" ? "active" : ""} onClick={() => setRole("passenger")}><UserRound size={14} />Passenger</button><button className={role === "driver" ? "active" : ""} onClick={() => setRole("driver")}><Navigation size={14} />Driver</button><button className={role === "fleet" ? "active" : ""} onClick={() => setRole("fleet")}><BusFront size={14} />Fleet</button></div>
          <div className="demo-notice" role="status"><span className="status-dot" /><span>{notice}</span></div>

          {role === "passenger" && stage === "search" && <form className="booking-form" onSubmit={bookRide}>
            <div className="booking-route-fields">
              <label className="demo-place-field"><span className="route-point pickup-point" /><span><small>Pickup</small><Input value={pickupQuery} onFocus={() => setActiveField("pickup")} onChange={(event) => setPickupQuery(event.target.value)} placeholder="Choose pickup" /></span><button type="button" aria-label="Use my location" title="Use my location" onClick={useMyLocation}><LocateFixed size={16} /></button></label>
              <span className="route-dots" />
              <label className="demo-place-field"><span className="route-point destination-point" /><span><small>Destination</small><Input value={destinationQuery} onFocus={() => setActiveField("destination")} onChange={(event) => setDestinationQuery(event.target.value)} placeholder="Where to?" required /></span><Search size={16} />
                {activeField && visibleSuggestions.length > 0 && <div className="place-suggestions">{visibleSuggestions.map((item, index) => <button type="button" key={`${item.name}-${index}`} onMouseDown={(event) => event.preventDefault()} onClick={() => selectSuggestion(item)}><MapPin size={14} /><span><strong>{item.name}</strong><small>{item.city || "Nearby place"}</small></span></button>)}</div>}
              </label>
            </div>
            <div className="booking-section-heading"><span>Choose a ride</span><small>Nearby · fare estimate</small></div>
            <div className="vehicle-choice-list">{vehicleCards.map((item) => { const Icon = item.icon; return <button type="button" key={item.id} className={`vehicle-choice ${vehicle === item.id ? "selected" : ""}`} onClick={() => setVehicle(item.id)}><span className={`choice-icon choice-${item.id}`}><Icon size={19} /></span><span className="choice-copy"><strong>{item.title}</strong><small>{item.time} · {item.note}</small></span><strong className="choice-fare">₹{item.price}</strong><span className="choice-radio" /></button>; })}</div>
            <div className="fare-breakdown"><span>Estimated fare <small>Final fare may vary with route</small></span><strong>₹{fare}</strong></div>
            <Button className="book-ride-button" type="submit" disabled={busy || !destinationQuery.trim()}>{busy ? "Finding your driver…" : <>Confirm {selectedVehicle.title} <ArrowRight size={16} /></>}</Button>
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
