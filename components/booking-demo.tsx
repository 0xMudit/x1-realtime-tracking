"use client";

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { detour } from "@/shared/detour";
import { DispatchInspector } from "./dispatch-inspector";
import { SidebarLinks, workspace, type DemoRole } from "./sidebar-links";
import { Activity, ArrowRight, Bike, BusFront, CarFront, LocateFixed, MapPin, Menu, Zap, ChevronDown, ChevronUp, X, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Navigation, ShieldCheck, UserRound, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {useRoom} from "./use-room";
import { useJourney, closed, currentAccount } from "./use-journey";
import { bookingLegMs, legEnd, labels, offerMs, progress, quote, travelMs, type Snapshot } from "@/shared/journey";
import type {Selection} from "./road-markers";
import {useCity} from "./use-city";
import {CityConsole,Pulse} from "./city-console";
import {actorPose,status} from "@/shared/living-city";
import {canRequest,cityProfiles} from "@/shared/city-fleet";
import { cityLimitKm, distanceKm, joinRoads, type RoadPath, pointAlong, reversePlace, roadLegs, searchPlaces, type Point, type Place } from "@/shared/geo-client";
import { savedPickup, savePickup } from "./pickup";
import { movingFleet, routeDemoFleet, type RoutedVehicle, type VehicleKind } from "./demo-fleet";

const DemoMap = dynamic(() => import("@/components/demo-map").then((mod) => mod.DemoMap), { ssr: false, loading: () => <div className="demo-map-loading">Loading live map…</div> });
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
const vehicleCards = [
  { id: "cab", title: "X1 Cab", icon: CarFront },
  { id: "auto", title: "X1 Auto", icon: Navigation },
  { id: "bus", title: "X1 Shuttle", icon: BusFront },
  { id: "bike", title: "X1 Bike", icon: Bike },
] as const;
const home = DELHI_PLACES[3];
const empty: Point[] = [];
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

function PlaceField({label,value,center,onChange,locate}: {
  label:string; value:Place|null; center:Point; onChange:(p:Place|null)=>void; locate?:()=>void;
}) {
  const [query,setQuery] = useState("");
  const [open,setOpen] = useState(false);
  const [results,setResults] = useState<Place[]>([]);
  const [message,setMessage] = useState("");
  const discover = Boolean(locate);
  useEffect(() => {
    if (!open || query.trim().length < 2 || value) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const local = localPlaceMatches(query).filter(p=>distanceKm(p.point,center)<=cityLimitKm);
      setResults(local);
      try {
        const found = await searchPlaces(query,center,controller.signal,discover?"discover":"nearby");
        if (controller.signal.aborted) return;
        const items = [...local,...found.filter(p=>discover || distanceKm(center,p.point)<=cityLimitKm)];
        setResults(items.slice(0,7));
        setMessage(items.length ? "" : "No places found. Try a different landmark.");
      } catch { if (!controller.signal.aborted && !local.length) setMessage("Place search unavailable. Please retry."); }
    },250);
    return () => { controller.abort(); window.clearTimeout(timer); };
  },[open,query,center,discover,value]);
  return <div className="demo-place-field" onBlur={e=>{if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);}}>
    <span className={"route-point "+(discover?"pickup-point":"destination-point")} />
    <span><small>{label}{discover ? value ? " · pinned" : "" : " · citywide"}</small>
      <Input aria-label={label} autoComplete="off" placeholder={discover?"Choose pickup":"Search a place or station"}
        value={value?.name ?? query} onFocus={e=>{
          e.target.select(); setOpen(true);
          if(window.matchMedia("(max-width:900px)").matches)
            e.target.closest(".demo-place-field")?.scrollIntoView({block:"start",behavior:"instant"});
        }}
        onKeyDown={e=>{if(e.key==="Escape") setOpen(false);}}
        onChange={e=>{setQuery(e.target.value);setResults([]);setMessage("Searching…");setOpen(true);onChange(null);}} />
    </span>
    {locate && <button type="button" aria-label="Use my location" onClick={locate}><LocateFixed size={16}/></button>}
    {open && !value && query.trim().length>=2 && <div className="place-suggestions">
      {results.length ? results.map((p,i)=><button key={i} type="button" onMouseDown={e=>e.preventDefault()} onClick={e=>{
        const field=e.currentTarget.closest(".demo-place-field");
        field?.querySelector("input")?.blur();
        onChange(p);setQuery("");setOpen(false);
        if(window.matchMedia("(max-width:900px)").matches)
          field?.closest(".demo-control-panel")?.scrollTo({top:0,behavior:"instant"});
      }}>
        <MapPin size={14}/><span><strong>{p.name}</strong><small>{distanceKm(p.point,center).toFixed(1)} km · {p.city || "Select place"}</small></span>
      </button>) : <p>{message}</p>}
    </div>}
  </div>;
}

export function BookingDemo({section,roleTab,children}:{
  section:string;
  roleTab:DemoRole;
  children:ReactNode;
}) {
  const isDemo = section==="ride";
  const [expanded,setExpanded]=useState(true);
  const [started,setStarted]=useState(isDemo);
  useEffect(()=>{
    if (isDemo && !started) {
      const timer=window.setTimeout(()=>setStarted(true),0);
      return ()=>window.clearTimeout(timer);
    }
  },[isDemo,started]);
  const {trip,ready,notice,setNotice,offset,history,clearHistory,create,action,reset,recover} = useJourney();
  function setRole(next:DemoRole) {
    location.hash=next==="passenger" ? "" : next;
  }
  const role = trip?.access==="driver"?"driver":roleTab;
  const owner = !trip || trip.access==="owner";
  const [pinPlace,setPickup] = useState<Place|null>(home);
  const [center,setCenter] = useState(home);
  const [dest,setDestination] = useState<Place|null>(null);
  const [stops,setStops] = useState<(Place|null)[]>([]);
  const [target,setTarget] = useState<Place|null>(null);
  const [departure,setDeparture] = useState("");
  const [manual,setManual] = useState(false);
  const [pin,setPin] = useState("");
  const [rating,setRating] = useState(5);
  const [review,setReview] = useState("");
  const [share,setShare] = useState("");
  const [preview,setPreview] = useState<{key:string;road?:RoadPath;error?:string}>();
  const [city,setCity]=useState(false);
  const [choice,setChoice]=useState<Selection|null>(null);
  const [approach,setApproach]=useState<{choice:Selection;road?:RoadPath;error?:string}>();
  const selectedApproach=choice && approach?.choice===choice ? approach.road : undefined;
  const [vehicle,setVehicle] = useState<VehicleKind>("cab");
  const [now,setNow] = useState(0);
  const [wallet, setWallet] = useState("");
  const [verified,setVerified]=useState(false);
  const [recoveryId,setRecoveryId]=useState("");
  useEffect(()=>{
    const timer=setTimeout(()=>setWallet(currentAccount()?.address||""),0);
    return ()=>clearTimeout(timer);
  },[]);
  const [replay,setReplay]=useState<{id:string;fraction:number;playing:boolean}|null>(null);
  const replayDuration=trip?travelMs(trip.road):0;
  const playing=replay?.playing && replay.id===trip?.id && isDemo;
  useEffect(()=>{
    if(!playing) return;
    let last=performance.now();
    const timer=window.setInterval(()=>{
      const time=performance.now();
      const delta=(time-last)/replayDuration;
      last=time;
      setReplay(old=>{
        if(!old?.playing) return old;
        const fraction=Math.min(1,old.fraction+delta);
        return {...old,fraction,playing:fraction<1};
      });
    },50);
    return ()=>window.clearInterval(timer);
  },[playing,replayDuration]);
  const [showHeat, setShowHeat] = useState(true);
  const [mobileNav, setMobileNav] = useState(false);
  const [panelHidden,setPanelHidden]=useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const panelRef=useRef<HTMLElement>(null);
  const mainRef=useRef<HTMLElement>(null);
  // Mobile browsers can resize just the visual viewport when the keyboard appears.
  useEffect(()=>{
    const viewport=window.visualViewport;
    const main=mainRef.current;
    if(!viewport || !main)return;
    const update=()=>{
      if(viewport.scale!==1)return;
      const keyboard=window.innerHeight-viewport.height>100;
      main.style.setProperty("--available-height",viewport.height+"px");
      main.toggleAttribute("data-keyboard",keyboard);
      if(keyboard && document.activeElement instanceof HTMLInputElement){
        document.activeElement.scrollIntoView({block:"center",behavior:"instant"});
      }
    };
    update();
    viewport.addEventListener("resize",update);
    return ()=>viewport.removeEventListener("resize",update);
  },[]);
  const [busy, setBusy] = useState(false);
  const acting=useRef(false);
  const [fallbackFleet, setRoutedFleet] = useState<RoutedVehicle[]>([]);
  const [loadingLocal, setFleetLoading] = useState(true);
  const [fleetRetry, setFleetRetry] = useState(0);
  const [fleetEpoch,setFleetEpoch]=useState(0);

  const gps = useRef(0);
  const pickup = trip?.pickup ?? center;
  const destination = trip?.destination ?? dest;
  const stage = trip?.stage ?? "search";
  const finished = trip && closed(trip);

  const choosePickup = useCallback((place:Place|null) => {
    gps.current++;
    setPickup(place);
    setCity(false);setChoice(null);
    setDestination(null);
    setStops([]);
    setNotice("");
    if(place) {setCenter(place);savePickup(place);}
  },[setNotice]);

  const locate = useCallback(()=>{
    const generation = ++gps.current;
    const denied = () => {if (generation === gps.current) setNotice("Location unavailable. Search for your pickup or use Delhi.");};
    if (!navigator.geolocation) return denied();
    setNotice("Locating your pickup…");
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if (generation !== gps.current) return;
      const point:Point = [coords.latitude,coords.longitude];
      choosePickup({point,name:"Your current location"});
      const active = gps.current;
      void reversePlace(point).then(place=>{
        if (active===gps.current && place) { setPickup(place); setCenter(place); savePickup(place); }
      }).catch(()=>{});
    },denied,{timeout:9000,maximumAge:60000});
  },[choosePickup,setNotice]);
  useEffect(()=>{
    if(!ready || !started || trip) return;
    const timer = window.setTimeout(()=>{
      const saved = savedPickup();
      if (saved) choosePickup(saved);
      else locate();
    },0);
    return ()=>{clearTimeout(timer);};
  },[ready,started,trip,choosePickup,locate]);

  const room=useRoom(pickup.point,ready && started && isDemo,fleetRetry);
  const sharedFleet=room.snapshot?.fleet;
  const routedFleet=sharedFleet??fallbackFleet;
  const fleetLoading=!sharedFleet && loadingLocal;
  const pickupLat = pickup.point[0], pickupLon = pickup.point[1];
  useEffect(() => {
    if (!ready || !started || !isDemo) return;
    let cancelled = false;
    const launch = window.setTimeout(() => {
      setRoutedFleet([]);
      setFleetLoading(true);
      setFleetEpoch(start);setNow(start);
      if(sharedFleet)return;
      void routeDemoFleet([pickupLat, pickupLon], (batch) => {
        if (!cancelled) setRoutedFleet((current) => {
          const merged=new Map(current.map(v=>[v.id,v]));
          for(const v of batch) merged.set(v.id,v);
          return [...merged.values()];
        });
      }, () => cancelled).finally(() => { if (!cancelled) setFleetLoading(false); });
    }, sharedFleet?0:room.offline?150:3500);
    const start = Date.now();
    const timer = window.setInterval(() => { const time = Date.now(); setNow(time); }, 250);
    return () => { cancelled = true; window.clearTimeout(launch); window.clearInterval(timer); };
  }, [pickupLat, pickupLon, fleetRetry, ready, started, isDemo,sharedFleet,room.offline]);
  const fleetClock=Math.max(0,now-fleetEpoch)/1000;
  const lab=useCity(routedFleet,isDemo && !fleetLoading,trip,pickup.point,room,choice?.id);
  const actors=lab.live?.frame.actors;
  const fleet=useMemo(()=>actors?actors.map(a=>actorPose(a)):movingFleet(routedFleet,fleetClock),[actors,routedFleet,fleetClock]);
  const phases=new Map(actors?.map(a=>[a.car.id,a.stale?"offline":a.phase]));
  const reservable=(id:string)=>canRequest(id) && (!actors || phases.get(id)==="free");
  const viewing=lab.open && !!lab.playback && (!trip || role==="fleet");
  const playback=viewing?lab.playback:lab.live;
  function openActivity(id:string) {
    if(busy || (trip && role!=="fleet")) return;
    setPanelHidden(false);
    lab.follow(id);
    const panel=document.querySelector(".demo-control-panel");
    if(panel) panel.scrollTop=0;
  }

  const path = useMemo(()=> !trip && pinPlace && dest && stops.every(Boolean)
    ? [pinPlace.point,...stops.map(p=>p!.point),dest.point] : null,[trip,pinPlace,dest,stops]);
  const key = JSON.stringify(path);
  useEffect(()=>{
    if (!path) return;
    let active = true;
    roadLegs(path).then(legs=>{
      if (legs.some(l=>l.points.length<2)) throw Error("Invalid stop");
      if(active) setPreview({key,road:joinRoads(legs)});
    }).catch(()=>{if(active) setPreview({key,error:"No road route available. Try another stop or destination."});});
    return ()=>{active=false;};
  },[key,path]);
  const road = preview?.key===key ? preview.road : undefined;
  const nearbyFleet = fleet.filter(v=>distanceKm(v.position,pickup.point)<=cityLimitKm);
  const bookable = nearbyFleet.filter(v=>reservable(v.id) && v.id!==trip?.candidate.id);
  const [expand,setExpand]=useState(false);
  const [shareCab,setShareCab]=useState(false);
  const [compare,setCompare]=useState(false);
  const pooled=shareCab && vehicle==="cab";
  const frame=lab.live?.frame;
  const market={pressure:Math.min(10,frame?.waiting.filter(w=>distanceKm(w.point,pickup.point)<2).length??0),
    rain:frame?.scenario==="rain"};
  const available = bookable.filter(v=>distanceKm(v.position,pickup.point)<=(expand?12:2))
    .sort((a,b)=>distanceKm(a.position,pickup.point)-distanceKm(b.position,pickup.point));
  const offers = vehicleCards.map(v=>{
    const count = Math.min(10,available.filter(f=>f.type===v.id).length);
    return {...v,count,...quote(v.id,road?.distance??0,count,market,shareCab)};
  });
  const selected = offers.find(v=>v.id===vehicle)!;
  const directFare=road ? quote(vehicle,road.distance,1,market,pooled).fare : 0;
  function chooseDriver(v:Selection) {
    if(acting.current || trip || !pinPlace) return;
    if(!lab.hold([v.id])) {setNotice("This driver just accepted a trip. Select another bright vehicle.");return;}
    setPanelHidden(false);lab.close();setChoice(v);setVehicle(v.type);setNotice("");
    void roadLegs([v.position,pinPlace.point]).then(([leg])=>{
      if(leg.points.length<2 || leg.distance<=0) throw Error();
      setApproach(current=>current?.choice===v?{choice:v,road:leg}:current);
    }).catch(()=>setApproach(current=>current?.choice===v?{choice:v,error:"No pickup route. Try another driver."}:current));
    setApproach({choice:v});
    const panel=document.querySelector(".demo-control-panel");
    if(panel) panel.scrollTop=0;
  }
  const clock = now+offset;
  const approaching = stage==="assigned";
  const activeRoad = approaching ? trip?.candidate.approach : trip?.road ?? road;
  const pct = trip ? progress(trip,clock) : 0;
  const poolMatch = trip?.pool;
  const legLabel = bookingLegMs / 1000 + "s";
  const secondsLeft = trip && activeRoad
    ? Math.ceil(Math.max(0, legEnd(trip) - Math.max(clock,trip.since)) / 1000)
    : 0;
  const position = !trip || finished || stage==="scheduled" ? null :
    stage==="offered" ? trip.candidate.position :
    stage==="arrived" ? pickup.point : pointAlong(activeRoad!.points,stage==="checkout"?1:pct);

  async function run(fn:()=>Promise<void>) {
    if (acting.current) return;
    acting.current=true;
    setBusy(true);
    setNotice("");
    try {await fn();}
    catch(e) {setNotice(e instanceof Error ? e.message : "Please try again.");}
    finally {acting.current=false;setBusy(false);}
  }
  const act = (name:string,payload?:object)=>run(()=>action(name,payload));
  function book() {
    void run(async()=>{
      if(!pinPlace || !dest || !road) throw Error("Select a route first.");
      const time = departure ? new Date(departure).getTime():0;
      if(departure && (!Number.isFinite(time) || time<=Date.now() || time>Date.now()+43200000)) throw Error("Pick a time in the next 12 hours.");
      gps.current++;
      if(choice) {
        if(!selectedApproach) throw Error("Choose a driver with a pickup route.");
        await create({pickup:pinPlace,destination:dest,stops:stops as Place[],road,kind:choice.type,
          departure:time,candidates:[{id:choice.id,position:choice.position,approach:selectedApproach}],
          requestedVehicle:choice.id,manual,verified,market,pooled});
        setChoice(null);setCity(false);
        return;
      }
      const pool = available.filter(v=>v.type===vehicle).slice(0,10);
      if(!pool.length) throw Error("No vehicles nearby. Choose another type.");
      if(!lab.hold(pool.map(v=>v.id))) throw Error("Availability changed. Please choose a ride again.");
      try {
      const legs = await roadLegs(pool.flatMap(v=>[v.position,pinPlace.point]));
      const candidates = pool.map((v,i)=>({id:v.id,position:v.position,approach:legs[i*2]}));
      await create({pickup:pinPlace,destination:dest,stops:stops as Place[],road,kind:vehicle,departure:time,candidates,manual,verified,market,pooled,expand});
      setCity(false);
      } catch(error) {
        lab.release();
        throw error;
      }
    });
  }
  function reroute() {
    void run(async()=>{
      if(!target || !position) return;
      const [road] = await roadLegs([position,target.point]);
      await action("reroute",{road,destination:target});
      setTarget(null);
    });
  }
  async function invite(t:Snapshot,mode:"driver"|"viewer") {
    const url = location.origin+"/#"+t.id+"."+t.invites![mode];
    setShare(url);
    try {await navigator.clipboard.writeText(url);setNotice("Copied "+mode+" link. Share only with someone you trust.");}
    catch {setNotice("Copy the private link below.");}
  }
  function again() {
    setCompare(false);setShareCab(false);reset();setDestination(null);setStops([]);setDeparture("");setShare("");setRole("passenger");
    setPin("");setReview("");setRating(5);setTarget(null);setManual(false);setVerified(false);setPreview(undefined);
  }
  async function connectWallet() {
    if (!window.ethereum) { setNotice("No browser wallet found · continue as guest or install a Web3 wallet"); return; }
    try {
      const result = await window.ethereum.request({ method: "eth_requestAccounts" });
      const address = Array.isArray(result) ? result[0] : "";
      if (!address) throw new Error("No wallet account was selected");
      async function identity(payload:object) {
        const response=await fetch("/api/identity",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
        if (!response.ok) throw Error("Wallet verification failed");
        return response.json();
      }
      const chainId=Number(await window.ethereum.request({method:"eth_chainId"}));
      const {message,id}=await identity({action:"challenge",address,chainId});
      const encoded=Array.from(new TextEncoder().encode(message),b=>b.toString(16).padStart(2,"0")).join("");
      const signature=await window.ethereum.request({method:"personal_sign",params:["0x"+encoded,address]});
      const account=await identity({action:"verify",id,signature});
      sessionStorage.setItem("x1.wallet",JSON.stringify(account));
      setWallet(account.address);
      setNotice("Wallet ownership verified for this tab. No transaction was sent.");
    } catch { setNotice("Could not verify this wallet. Retry sign-in or use guest mode."); }
  }


  useEffect(()=>{
    const panel=panelRef.current;
    if(!panel)return;
    panel.scrollTop=0;
    if(stage==="assigned" || stage==="ride") {
      const id=requestAnimationFrame(()=>setSheetOpen(false));
      return ()=>cancelAnimationFrame(id);
    }
  },[stage,role,viewing,section]);

  const readyToBook=!trip && !choice && road && selected.count>0;
  const title=workspace.find(item=>item.id===section)?.label;
  useEffect(()=>{
    if (!mobileNav) return;
    const desktop=window.matchMedia("(min-width:901px)");
    const dismiss=()=>{if(desktop.matches)setMobileNav(false);};
    desktop.addEventListener("change",dismiss);
    const close=(e:KeyboardEvent)=>{ if(e.key==="Escape") setMobileNav(false); };
    document.addEventListener("keydown",close);
    return ()=>{desktop.removeEventListener("change",dismiss);document.removeEventListener("keydown",close);};
  },[mobileNav]);
  return <div className={`dashboard demo-dashboard ${expanded?"sidebar-expanded":"sidebar-collapsed"} ${mobileNav ? "mobile-menu-open" : ""}`}>
    <aside className="sidebar demo-sidebar" aria-label="Primary navigation">
      <div className="sidebar-brand-row">
      <a href="#" className="brand" onClick={()=>{if(owner)setRole("passenger");setMobileNav(false);}}><span className="brand-mark">X</span><span className="brand-copy"><span className="brand-name">X1 Kashmir</span><span className="brand-caption">Mobility demo</span></span></a>
      <button type="button" className="mobile-drawer-close" aria-label="Close menu" onClick={()=>setMobileNav(false)}><X size={20}/></button>
      <button type="button" className="sidebar-toggle" aria-expanded={expanded}
        aria-label={expanded?"Collapse sidebar":"Expand sidebar"} onClick={()=>setExpanded(value=>!value)}>
        {expanded?<PanelLeftClose size={17}/>:<PanelLeftOpen size={17}/>}
      </button>
      </div>
      <SidebarLinks active={section} role={isDemo?role:undefined} chooseRole={owner?next=>{setPanelHidden(false);setRole(next);}:undefined} showRoles={owner} close={()=>setMobileNav(false)}/>
      <div className="sidebar-bottom"><span className="demo-guest-label"><ShieldCheck size={13} /> Synthetic demo</span><p>Use sample places. Drivers and payments are simulated.</p></div>
    </aside>
    {mobileNav && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <main ref={mainRef} className="demo-main" inert={mobileNav}>
      <header className="demo-topbar"><button className="mobile-menu-toggle demo-mobile-menu" onClick={() => setMobileNav((open) => !open)} aria-label="Toggle navigation" aria-expanded={mobileNav}><Menu size={19} /></button><div className="demo-brand-mobile"><span className="brand-mark">X</span><strong>{title}</strong></div><div className="demo-breadcrumb"><span>Workspace</span><ArrowRight size={13} /><strong>{title}</strong></div><div className="demo-top-actions"><span className="guest-pill"><span className="status-dot" /> {wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : "Guest session"}</span><button className="wallet-button" onClick={connectWallet}><Wallet size={14} />{wallet ? "Connect another wallet" : "Sign in with wallet"}</button></div></header>
      {!isDemo ? children : !ready ? <div className="demo-map-loading">Opening ride…</div> :
      <div className="demo-body" data-panel={panelHidden?"hidden":"shown"} data-bookable={!!readyToBook} data-sheet={sheetOpen?"open":"split"} data-stage={stage}>
        <section className="demo-map-panel" data-night={playback?.frame.night} aria-label="Live trip map">

          <DemoMap comparison={compare && !viewing && trip?.access==="owner" ? trip.comparison:undefined} playback={playback} inspect={viewing?lab.inspect:""}
            onInspect={!busy && (!trip || viewing)?openActivity:undefined} city={viewing || (city && !trip)} choice={!viewing && role==="passenger"?choice:null}
            choose={!busy && !trip && !viewing && role==="passenger" && pinPlace?chooseDriver:undefined}
            approach={!viewing && role==="passenger"?selectedApproach?.points:undefined} replay={replay && replay.id===trip?.id ? replay.fraction : undefined} pickup={pickup.point} destination={viewing?null:destination?.point??null} fleetCenter={pickup.point} fleet={routedFleet} epoch={fleetEpoch} trip={viewing?null:trip} offset={offset}
            route={viewing?empty:activeRoad?.points??empty}
            stage={viewing?"search":stage} showHeat={showHeat} pickupLabel={pickup.name}/>
          {trip && !viewing ? <div className="demo-map-caption"><span className="status-dot"/>{labels[trip.stage]}</div> :
            <button className="city-toggle" disabled={busy} aria-pressed={city || viewing} onClick={()=>{if(viewing){lab.close();setCity(false);}else setCity(!city);setChoice(null);}}>
              <LocateFixed size={15}/>{city || viewing?"Near pickup":"City view"}<span>{fleet.length}/{cityProfiles.length}</span>
            </button>}
          <button className={`heat-toggle ${showHeat ? "on" : ""}`} onClick={() => setShowHeat((value) => !value)}><Activity size={14} /> Demand heat <span>{showHeat ? "ON" : "OFF"}</span></button>
          {!trip && <Pulse lab={lab} onOpen={()=>openActivity("")}/>}
          {showHeat && !(replay && replay.id===trip?.id) && <div className="heat-legend"><i /> Low demand <i /> Busy <i /> High demand</div>}

          {stage==="complete" && trip && replay?.id===trip.id ?
            <div className="personal-replay">
              <button onClick={()=>setReplay({...replay,playing:!replay.playing,fraction:replay.fraction>=1?0:replay.fraction})}>{replay.playing?"Pause":"Play"}</button>
              <input type="range" aria-label="Ride replay" min="0" max="1000" value={Math.round(replay.fraction*1000)}
                onChange={e=>setReplay({...replay,playing:false,fraction:+e.target.value/1000})}/>
              <button onClick={()=>setReplay(null)}>Close</button>
            </div> :
          <div className="map-vehicle-count"><i/>{city?bookable.length+" available":available.length+" nearby"}
            {!fleetLoading && nearbyFleet.length<cityProfiles.length && <button onClick={()=>{setChoice(null);setFleetRetry(n=>n+1);}}>Retry routes</button>}
          </div>}
        </section>
        <button type="button" className="ride-panel-toggle" aria-controls="ride-controls"
          aria-expanded={!panelHidden} title={panelHidden?"Show ride panel":"Hide ride panel"}
          aria-label={panelHidden?"Show ride panel":"Hide ride panel"}
          onClick={()=>{setSheetOpen(false);setPanelHidden(hidden=>!hidden);}}>
          {panelHidden?<PanelRightOpen size={19}/>:<PanelRightClose size={19}/>}
          {panelHidden && <span>{viewing?"Living City":trip?labels[trip.stage]:"Ride panel"}</span>}
        </button>
        <div className="ride-sheet">
        <aside ref={panelRef} className="demo-control-panel" id="ride-controls">
          <button type="button" aria-controls="ride-controls" aria-expanded={sheetOpen} className="sheet-toggle"
            onClick={()=>setSheetOpen(open=>!open)}>
            <span>{viewing?"Living City":role==="fleet"?"Fleet operations":trip?labels[trip.stage]:role==="driver"?"Driver console":dest?"Choose a ride":"Where to?"}</span>
            <span>{sheetOpen?"Show map":"Expand"}{sheetOpen?<ChevronDown size={16}/>:<ChevronUp size={16}/>}</span>
          </button>
          {viewing && <CityConsole lab={lab}/>}
          {!viewing && <>
          <div className="demo-panel-head"><div><div className="demo-kicker">X1 · {trip?.access==="viewer"?"READ ONLY":"RIDE SIMULATOR"}</div>
          <h1>{role==="fleet"?"Fleet operations":trip?labels[trip.stage]:role==="driver"?"Driver console":"Where to?"}</h1></div></div>
          {owner && <div className="role-tabs" aria-label="Select demo role"><button className={role === "passenger" ? "active" : ""} onClick={() => setRole("passenger")}><UserRound size={14} />Passenger</button><button className={role === "driver" ? "active" : ""} onClick={() => setRole("driver")}><Navigation size={14} />Driver</button><button className={role === "fleet" ? "active" : ""} onClick={() => setRole("fleet")}><BusFront size={14} />Fleet</button></div>}
          {notice && <div className="demo-notice" role="status">{notice}</div>}
          {!trip && role==="passenger" && <fieldset disabled={busy} className="booking-form ride-stack">
            {choice && <div className="driver-pick" role="status">
              <div><span className="status-dot"/>Selected · {choice.id}
                <button type="button" onClick={()=>setChoice(null)}>Clear</button></div>
              <strong>{choice.driver}</strong>
              <small>{selectedApproach ? legLabel+" to pickup · "+(selectedApproach.distance/1000).toFixed(1)+" km" :
                approach?.error || "Calculating pickup route…"}</small>
              {road && selectedApproach ? <Button className="book-ride-button" disabled={busy} onClick={book}>
                {busy?"Requesting…":(departure?"Schedule ":"Book ")+choice.id+" · ₹"+directFare}</Button> :
                !dest && <button className="choose-dest" type="button" onClick={()=>document.querySelector<HTMLInputElement>('input[aria-label="Destination"]')?.focus()}>Enter destination <ArrowRight size={14}/></button>}
            </div>}
            {!dest && !choice && <a className="rush-launch" href="#rush"><Zap size={16} fill="currentColor"/>
              <span>Simulate Rush Hour<small>Around pickup · 300 requests · 64 cabs</small></span><ArrowRight size={16}/></a>}
            <div className="booking-route-fields">
              <PlaceField label="Pickup" center={center.point} value={pinPlace} onChange={choosePickup} locate={locate}/>
              {stops.map((p,i)=><div className="trip-row" key={i}>
                <PlaceField label={"Stop "+(i+1)} center={center.point} value={p} onChange={next=>setStops(stops.map((s,j)=>j===i?next:s))}/>
                <button aria-label={"Remove stop "+(i+1)} onClick={()=>setStops(stops.filter((_,j)=>j!==i))}>Remove</button>
              </div>)}
              <PlaceField key={String(center.point)} label="Destination" center={center.point} value={dest} onChange={setDestination}/>
            </div>
            <div className="trip-row">
              <button disabled={stops.length>=2} onClick={()=>setStops([...stops,null])}>+ Add stop</button>
              <details><summary>Schedule</summary><label>Within 12 hours<Input type="datetime-local" value={departure} onChange={e=>setDeparture(e.target.value)}/></label></details>
            </div>
            {!choice && <div className="pick-hint"><span className="status-dot"/>Tap a bright vehicle to request that driver</div>}
            <div className="booking-section-heading"><span>{choice?"Or match automatically":"Nearby rides"}</span><small>{road?(road.distance/1000).toFixed(1)+" km":expand?"Within 12 km":"Within 2 km"}</small></div>
            <small>All rides · {legLabel} pickup · {legLabel} ride</small>
            {path && !road && <p>{preview?.key===key?preview.error:"Finding road route…"}</p>}
            <div className="vehicle-choice-list">{offers.map(item=><button key={item.id} disabled={!item.count} className={"vehicle-choice "+(!choice && item.id===vehicle?"selected":"")} onClick={()=>{setChoice(null);setVehicle(item.id);}}>
              <span className={"choice-icon choice-"+item.id}><item.icon size={19}/></span>
              <span className="choice-copy"><strong>{item.title}</strong><small>{item.count} nearby{item.count && road?" · "+item.factor.toFixed(2)+"× demand":""}</small></span>
              <strong className="choice-fare">{road && item.count?"₹"+item.fare:"—"}</strong><span className="choice-radio"/>
            </button>)}</div>
            <details className="x1-options"><summary>Ride options · {market.rain?"Rain · ":""}{market.pressure} nearby waiting groups{pooled?" · Pool":""}</summary>
              <label><input type="checkbox" checked={expand} onChange={e=>setExpand(e.target.checked)}/> Compare up to 10 drivers within 12 km</label>
              <label><input type="checkbox" checked={shareCab} onChange={e=>setShareCab(e.target.checked)}/> Pool a cab · save 20%</label>
              <p>One simulated co-rider joins along your route. Supply, rain and waiting groups affect the quote. Prices lock at booking.</p>
            </details>
            {wallet && <details><summary>Wallet dispatch and recovery</summary>
              <label><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/> Require a different signed-in driver</label>
              <p>Open the driver link in a second browser. Each wallet can drive one verified trip at a time.</p>
              <Input aria-label="Ride ID" value={recoveryId} onChange={e=>setRecoveryId(e.target.value)} placeholder="Recover using ride ID"/>
              <button disabled={!recoveryId} onClick={()=>run(()=>recover(recoveryId))}>Recover ride</button>
              <button onClick={()=>{sessionStorage.removeItem("x1.wallet");setWallet("");setVerified(false);}}>Sign out</button>
            </details>}
            {!verified && <label><input type="checkbox" checked={manual} onChange={e=>setManual(e.target.checked)}/> Manual dispatch · accept from Driver</label>}
            {!choice && <Button className="book-ride-button automatic-book" disabled={!road || !selected.count || busy} onClick={book}>{busy?"Finding driver…":(departure?"Schedule ":"Book ")+selected.title+(road?" · ₹"+selected.fare:"")}</Button>}
            <small>Demo only. Fares reflect distance and nearby supply. Pickup is saved in a browser cookie. Booking stores trip details privately for 24 hours. Use sample locations.</small>
          </fieldset>}

          {role==="fleet" && <div className="ride-stack booking-form">
            <a className="rush-launch" href="#rush"><Zap size={16} fill="currentColor"/>
              <span>Simulate Rush Hour<small>Compare pooling and dispatch</small></span><ArrowRight size={16}/></a>
            {lab.live && <Button onClick={()=>openActivity("")}>Living City · activity and scenarios</Button>}
            <strong>{bookable.length} available citywide · {available.length} nearby</strong>
            {trip && <p>{trip.candidate.id} · {labels[trip.stage]} · {trip.dispatch==="redis"?"Redis GEO":"Local shortlist"}</p>}
            {nearbyFleet.map(v=><div key={v.id} className="trip-row"><strong>{v.id}</strong><span>{v.driver}</span><span>{!finished && trip?.candidate.id===v.id?"Reserved":phases.get(v.id) && phases.get(v.id)!=="free"?status[phases.get(v.id)!]:!canRequest(v.id)?"On a ride":distanceKm(v.position,pickup.point).toFixed(1)+" km"}</span></div>)}
          </div>}
          {!trip && role==="driver" && <div className="ride-stack booking-form">
            <strong>Waiting for a request</strong>
            <p>Choose Manual dispatch when booking as a passenger. Return here or open the private driver link on another device to accept the request.</p>
            <Button onClick={()=>setRole("passenger")}>Plan a ride</Button>
          </div>}
          {trip && role!=="fleet" && <fieldset disabled={busy} className="ride-stack booking-form">
            {trip.verified && <div className="trip-route"><strong>Wallet dispatch</strong><small>Ride ID · {trip.id}</small>
              {owner && <p>Send the driver link to another wallet. Only that driver can start this ride.</p>}
              {trip.access==="driver" && !wallet && <button onClick={connectWallet}>Verify driver wallet</button>}
            </div>}
            <div className="assigned-driver-card">
              <Image src={"https://randomuser.me/api/portraits/men/"+(Number(trip.candidate.id.slice(-2))+40)+".jpg"} alt="" width={45} height={45} unoptimized referrerPolicy="no-referrer"/>
              <span className="driver-identity"><strong>{trip.driver}</strong><small>{trip.kind} · demo driver</small></span><span className="plate-number">{trip.candidate.id}</span>
            </div>
            <div className="trip-route">
              {(approaching || stage==="offered") && <small>{trip.requestedVehicle?"Selected on map":"Matched by road ETA"}{stage==="offered" && " · "+legLabel+" to pickup"}</small>}
              <small>Pickup</small><strong>{pickup.name}</strong>
              {trip.stops.map((p,i)=><span key={i}>Via {p.name}</span>)}
              <small>Destination</small><strong>{trip.destination.name}</strong>
            </div>
            <div className="trip-row"><span>Locked fare · {trip.factor.toFixed(2)}×</span><strong>₹{trip.fare}</strong></div>
            {owner && trip.comparison && <DispatchInspector trip={trip} open={compare} toggle={setCompare}/>}
            {trip.pooled && <div className="trip-route"><strong>Shared cab · 20% off</strong>
              {poolMatch && <small>{poolMatch.name} · simulated co-rider · {stage==="ride" ?
                pct<poolMatch.board?"joining at "+Math.round(poolMatch.board*100)+"%":
                pct<poolMatch.exit?"on board until "+Math.round(poolMatch.exit*100)+"%":"dropped off":
                ["complete","checkout"].includes(stage)?"dropped off":"matched along your route"}</small>}
              {poolMatch && !trip.closure && <small>At booking · {poolMatch.walkMetres} m walk · no extra driving</small>}</div>}
            {trip.predictedEnd && trip.actualEnd && <small>Demo schedule · {Math.round(Math.abs(trip.actualEnd-trip.predictedEnd)/1000)}s {trip.actualEnd===trip.predictedEnd?"difference":trip.actualEnd>trip.predictedEnd?"late":"early"}</small>}
            {stage==="scheduled" && <strong>Scheduled for {new Date(trip.departure).toLocaleString()}</strong>}
            {stage==="offered" && <>
              <p>Offer for {trip.candidate.id} expires in {Math.max(0,Math.ceil((trip.since+offerMs-clock)/1000))}s</p>
              {role==="driver" && (!trip.verified || !owner)?<div className="trip-row"><Button onClick={()=>act("accept")}>Accept</Button><button onClick={()=>act("decline")}>Decline</button></div>:owner && !trip.verified && <button onClick={()=>setRole("driver")}>Open driver console</button>}
            </>}
            {(approaching || stage==="ride") && activeRoad && <>
              <div className="driver-progress ride-priority"><div style={{width:pct*100+"%"}}/></div>
              <div className="trip-row ride-priority"><strong>{((1-pct)*activeRoad.distance/1000).toFixed(1)} km left</strong><span>{approaching ? "Pickup" : "Ride"} · {legLabel}</span></div>
              <small className="ride-priority">{secondsLeft} {secondsLeft===1?"second":"seconds"} to {approaching ? "pickup" : "destination"}</small>
            </>}
            {approaching && role==="driver" && (!trip.verified || !owner) && <Button onClick={()=>act("arrive")}>Simulate arrival</Button>}
            {owner && role==="passenger" && (approaching || stage==="arrived") && <div className="trip-row ride-priority"><span>Pickup PIN · share at pickup</span><strong className="ride-code">{trip.pin}</strong></div>}
            {stage==="arrived" && trip.access!=="viewer" && (!trip.verified || !owner) && <>
              <label className="ride-priority">Enter passenger PIN<Input aria-label="Pickup PIN" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,""))}/></label>
              <Button className="book-ride-button ride-priority" disabled={pin.length!==4 || trip.attempts>=5} onClick={()=>act("start",{pin})}>Start ride</Button>
              {trip.attempts>=5 && <p>PIN locked. Passenger must cancel and rebook.</p>}
            </>}
            {stage==="ride" && owner && role==="passenger" && <details>
              <summary>Road closure or destination change</summary>
              {!trip.stops.length && <button onClick={()=>run(async()=>{
                const next=await detour(trip.road,pct);
                await action("reroute",{...next,destination:trip.destination});
                setNotice("Rerouted around the closure · original fare retained.");
              })}>Close a road ahead and reroute</button>}
              {trip.stops.length>0 && <small>Closure demo requires a single destination.</small>}
              <p>Replaces remaining stops. Your fare stays locked.</p>
              <PlaceField label="New destination" center={pickup.point} value={target} onChange={setTarget}/>
              <Button disabled={!target} onClick={reroute}>Update route</Button>
            </details>}
            {!finished && owner && role==="passenger" && <>
              <div className="trip-row"><button onClick={()=>invite(trip,"viewer")}>Share read-only trip</button><button onClick={()=>invite(trip,"driver")}>Driver link</button></div>
              {share && <Input readOnly aria-label="Private link" onFocus={e=>e.target.select()} value={share}/>}
              <small>Private links grant access for 24 hours. Driver links can control dispatch and start with a PIN.</small>
              <details><summary>Safety check-in</summary>
                <p>Records your status for trip viewers. No emergency services are contacted.</p>
                <button disabled={trip.checkedIn} onClick={()=>act("checkin")}>{trip.checkedIn?"Checked in":"I’m safe"}</button>
                <button onClick={()=>setNotice("Demo call to "+trip.driver+" · no call placed.")}>Contact driver</button>
              </details>
              {stage==="checkout"?<div className="trip-route ride-priority">
                <strong>Sandbox checkout</strong>
                <small>No real charges. Use test data only.</small>
                {!trip.paymentPending && <>
                  <Button className="book-ride-button" onClick={()=>act("checkout")}>Approve test payment · ₹{trip.fare}</Button>
                  <button onClick={()=>act("checkout",{scenario:"lost"})}>Simulate lost confirmation</button>
                  <button onClick={()=>act("checkout",{scenario:"decline"})}>Test a decline</button>
                </>}
                {trip.paymentPending && <Button onClick={()=>act("reconcile")}>Recover payment receipt</Button>}
                {trip.stripeAvailable && !trip.receiptPending && <button onClick={()=>act("stripe")}>{trip.paymentPending?"Resume":"Open"} Stripe sandbox</button>}

              </div>:
                <button onClick={()=>act("cancel")}>Cancel ride</button>}
            </>}
            {trip.checkedIn && <p>Passenger checked in · simulation</p>}
            {stage==="complete" && <>
              <strong className="ride-priority">Receipt X1-{trip.id.slice(0,8)} · ₹{trip.fare}</strong><small>{trip.payment?.provider==="stripe-test"?"Stripe test mode":"X1 sandbox"} · {trip.payment?.status??"paid"} · No money moved.</small>
              <button onClick={()=>setReplay({id:trip.id,fraction:0,playing:true})}>Replay final route · 1×</button>
              {owner && trip.payment && <details><summary>Payment details</summary>
                <p>{trip.payment.reference}</p>
                {trip.payment.status==="paid" && <button onClick={()=>act("refund")}>Refund test payment · ₹{trip.fare}</button>}
                {trip.payment.provider==="stripe-test" && <button onClick={()=>act("reconcile")}>Check payment status</button>}
              </details>}
              {trip.rating ? <p>{trip.rating}/5 stars · {trip.review}</p>:owner && role==="passenger" && <>
                <div className="trip-row">{[1,2,3,4,5].map(n=><button key={n} aria-label={n+" stars"} aria-pressed={rating===n} onClick={()=>setRating(n)}>{n<=rating?"★":"☆"}</button>)}</div>
                <Input aria-label="Review" placeholder="Optional feedback" maxLength={500} value={review} onChange={e=>setReview(e.target.value)}/>
                <Button onClick={()=>act("rate",{rating,review})}>Save rating</Button>
              </>}
            </>}
            {(finished || !owner) && <button onClick={again}>{owner?"Book another ride":"Leave shared trip"}</button>}
            {owner && role==="driver" && <button onClick={()=>setRole("passenger")}>Back to passenger</button>}
          </fieldset>}
          {owner && role==="passenger" && history.length>0 && <details className="ride-history"><summary>Ride history · {history.length}</summary>
            {history.map(r=><p key={r.id}><strong>{r.destination} · ₹{r.fare}</strong><br/>{new Date(r.time).toLocaleString()} · X1-{r.id.slice(0,8)} · {r.status || "paid"} {r.rating && " · "+r.rating+"/5"}</p>)}
            <button onClick={clearHistory}>Clear local history</button>
          </details>}
          </>}
        </aside>
        {role==="passenger" && !viewing && readyToBook && <div className="mobile-book-bar">
          <Button className="book-ride-button" disabled={busy} onClick={book}>{busy?"Finding driver…":(departure?"Schedule ":"Book ")+selected.title+" · ₹"+selected.fare}</Button>
        </div>}
        </div>
      </div>}
    </main>
  </div>;
}
