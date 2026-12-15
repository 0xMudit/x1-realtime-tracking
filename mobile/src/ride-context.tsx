import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import * as Location from "expo-location";
import { AppState, Share } from "react-native";
import type { LatLng } from "react-native-maps";
import { distanceKm, type Point, type RoadPath } from "../../shared/geo-client";
import { labels, progress, quote, type Kind, type Snapshot } from "../../shared/journey";
import { moveFleet, planFleet, routeFleet, roads, tripPose, type FleetPlan } from "./fleet-motion";
import { usePreferences } from "./preferences";
import { webOrigin } from "./web-origin";

export type { FleetPlan } from "./fleet-motion";
export type VehicleKind = Kind;
export type Place = { title: string; subtitle?: string; coordinate: LatLng };
export type Driver = { name: string; photo: string; plate: string; rating: string; car: string };
type Session = {id:string;token:string};
const delhi: Place = {title:"Connaught Place", subtitle:"New Delhi", coordinate:{latitude:28.6328, longitude:77.2197}};
const point = ({latitude,longitude}: LatLng): Point => [latitude,longitude];
const coords = ([latitude,longitude]: Point) => ({latitude,longitude});
const describe = (place: Place) => ({name:place.title,point:point(place.coordinate)});
const cars = {cab:"White cab",auto:"Green-yellow auto",bus:"Red shuttle",bike:"Motorcycle"};

async function send(action: string, session?: Session, data: object = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch(webOrigin + "/api/journeys", {
      method:"POST", signal:controller.signal,
      headers:{"Content-Type":"application/json",...(session && {Authorization:"Bearer " + session.token})},
      body:JSON.stringify({action,id:session?.id,...data}),
    });
    const body = await response.json();
    if (!response.ok) throw Error(body.error || "Ride unavailable");
    return body as Snapshot & {token?:string};
  } finally { clearTimeout(timer); }
}

function useRideState() {
  const {prefs,update,record} = usePreferences();
  const [pickup,setPickup] = useState<Place>(delhi);
  const [destination,setDestination] = useState<Place|null>(null);
  const [vehicle,setVehicle] = useState<Kind>(prefs.preferred);
  const [notice,setNotice] = useState("Choose a pickup and destination");
  const [trip,setTrip] = useState<Snapshot|null>(null);
  const [session,setSession] = useState<Session|null>(null);
  const [busy,setBusy] = useState(false);
  const lock = useRef(false);
  const initial = useMemo(()=>planFleet(point(pickup.coordinate)),[pickup.coordinate]);
  const [routed,setRouted] = useState<{initial:FleetPlan[];plans:FleetPlan[]}|null>(null);
  const plans=routed?.initial===initial?routed.plans:initial;
  const [elapsed,setElapsed] = useState(0);
  const [now,setNow] = useState(Date.now);
  const [foreground,setForeground] = useState(true);
  const [retry,setRetry] = useState(0);
  const [preview,setPreview] = useState<{start:Place;end:Place;path:RoadPath}|null>(null);
  const stage = trip?.stage ?? "search";
  const ended = stage==="complete" || stage==="cancelled" || stage==="unmatched";
  const path = preview?.start===pickup && preview.end===destination ? preview.path : null;
  const [clockOffset,setClockOffset] = useState(0);
  const clock = useRef(0);
  const latest = useRef(0);

  useEffect(() => {
    const sub = AppState.addEventListener("change", state => setForeground(state==="active"));
    return () => sub.remove();
  },[]);
  useEffect(() => {
    if (!foreground) return;
    let previous = Date.now();
    const timer = setInterval(() => {
      const time = Date.now();
      clock.current += (time-previous)*prefs.speed/1000;
      previous = time;
      setElapsed(clock.current);
      setNow(time);
    }, 800);
    return () => clearInterval(timer);
  },[foreground,prefs.speed]);
  useEffect(() => {
    const controller = new AbortController();
    void routeFleet(initial,controller.signal,batch => {
      const byId = new Map(batch.map(car => [car.id,car]));
      setRouted(prev => ({initial,plans:(prev?.initial===initial?prev.plans:initial).map(car => byId.get(car.id) ?? car)}));
    });
    return () => controller.abort();
  },[initial,retry]);
  const fleet = useMemo(() => moveFleet(plans,elapsed),[plans,elapsed]);
  const nearby = fleet.filter(car => distanceKm(car.position,point(pickup.coordinate)) <= 2);
  const quoteFares = path ? Object.fromEntries((["cab","auto","bus","bike"] as const).map(kind =>
    [kind,quote(kind,path.distance,nearby.filter(car => car.type===kind).length).fare]
  )) as Record<Kind,number> : null;

  useEffect(() => {
    if (!destination || stage!=="search") return;
    const controller = new AbortController();
    void roads([point(pickup.coordinate),point(destination.coordinate)],controller.signal).then(([road]) => {
      if (controller.signal.aborted) return;
      if (road.points.length<2 || road.distance<=0) throw Error("Choose different stops.");
      setPreview({start:pickup,end:destination,path:road});
      setNotice((road.distance/1000).toFixed(1)+" km by road · Simulated fare");
    }).catch(() => { if (!controller.signal.aborted) setNotice("No road route available. Retry or change the stops."); });
    return () => controller.abort();
  },[pickup,destination,stage,retry]);

  function apply(snapshot:Snapshot) {
    if (snapshot.serverTime < latest.current) return;
    latest.current = snapshot.serverTime;
    setClockOffset(snapshot.serverTime-Date.now());
    setNow(Date.now());
    setTrip(old => old?.id===snapshot.id && old.revision===snapshot.revision && old.walletPending===snapshot.walletPending && old.stage===snapshot.stage && old.candidate.id===snapshot.candidate.id ? old : snapshot);
    setPickup(old => old.title===snapshot.pickup.name && distanceKm(point(old.coordinate),snapshot.pickup.point)<.00001 ? old : {title:snapshot.pickup.name,coordinate:coords(snapshot.pickup.point)});
    setDestination(old => old?.title===snapshot.destination.name && distanceKm(point(old.coordinate),snapshot.destination.point)<.00001 ? old : {title:snapshot.destination.name,coordinate:coords(snapshot.destination.point)});
    setVehicle(snapshot.kind);
    setNotice(snapshot.warning || labels[snapshot.stage]);
    if (snapshot.access==="owner" && snapshot.walletBalance!==undefined &&
        (snapshot.walletKey || snapshot.walletBalance!==prefs.credit?.balance)) {
      update({credit:{key:snapshot.walletKey ?? prefs.credit?.key,balance:snapshot.walletBalance}});
    }
    if (snapshot.stage==="complete" && snapshot.access==="owner") record({
      id:snapshot.id, vehicle:snapshot.kind, fare:snapshot.fare, updatedAt:new Date(snapshot.since).toISOString(),
      rating:snapshot.rating, method:snapshot.payment?.provider, status:snapshot.payment?.status,
    });
  }
  useEffect(() => {
    if (!foreground || !session || ended || busy) return;
    let active=true;
    let timer:ReturnType<typeof setTimeout>;
    async function sync() {
      try {
        const result = await send("read",session!);
        if (active && !lock.current) apply(result);
      } catch { if (active) setNotice("Trip updates interrupted. Reconnecting…"); }
      if(active) timer=setTimeout(sync,2500);
    }
    timer=setTimeout(sync,1400);
    return () => { active=false; clearTimeout(timer); };
    // Session changes invalidate in-flight reads. The snapshot handler only writes current state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[session,ended,busy,foreground]);

  async function perform(fn:()=>Promise<void>) {
    if (lock.current) return;
    lock.current=true;
    setBusy(true);
    try { await fn(); }
    catch(error) { setNotice(error instanceof Error ? error.message : "Try again."); }
    finally { lock.current=false;setBusy(false); }
  }

  function bookRide() {
    return perform(async () => {
      if (!path || !destination || trip) throw Error("Select both places from search first.");
      const pool = nearby.filter(car => car.type===vehicle);
      if (!pool.length) throw Error("No nearby vehicles of this type. Choose another ride.");
      setNotice("Finding a nearby driver…");
      const paths = await roads(pool.flatMap(car => [car.position,point(pickup.coordinate)]));
      const candidates = pool.map((car,i) => ({id:car.id,position:car.position,approach:paths[i*2]}))
        .filter(c => c.approach.points.length>1 && c.approach.distance>0);
      if (!candidates.length) throw Error("No driver has a route to this pickup.");
      const result = await send("create",undefined,{walletKey:prefs.credit?.key,plan:{
        pickup:describe(pickup), destination:describe(destination), road:path,
        kind:vehicle,candidates,departure:0,manual:false,stops:[],
      }});
      if (!result.token) throw Error("Trip access unavailable");
      setSession({id:result.id,token:result.token});
      apply(result);
    });
  }

  function openTrip(link:string) {
    return perform(async () => {
      const match = /(?:^|#)([a-f0-9-]{36})\.([a-f0-9]{48})$/.exec(link.trim());
      if (!match) throw Error("Paste the full driver or viewer invite link.");
      const invite = {id:match[1],token:match[2]};
      const snapshot = await send("read",invite);
      setSession(invite);
      apply(snapshot);
    });
  }
  const version = {revision:trip?.revision,candidate:trip?.candidate.id};
  function act(action:string, data?:object) {
    return perform(async () => {
      if (!session) return;
      apply(await send(action,session,{...version,...data}));
    });
  }
  function reset() {
    if (trip?.stage==="complete" && trip.access==="owner")
      setPickup({title:trip.destination.name,coordinate:coords(trip.destination.point)});
    setSession(null); setTrip(null); setDestination(null); setPreview(null);
    setVehicle(prefs.preferred);latest.current=0; setNotice("Choose your next destination");
  }
  function finishRide(rating?:number, review="", onFinish?:()=>void) {
    if (!session || trip?.access!=="owner" || trip.stage!=="complete") return;
    return perform(async()=>{
      if (rating) apply(await send("rate",session,{...version,rating,review:review.trim()}));
      reset();
      onFinish?.();
    });
  }
  function resetRide() {
    if (busy) return;
    if (ended || trip?.access!=="owner") return reset();
    void perform(async () => {
      if (session) await send("cancel",session,version);
      reset();
    });
  }
  async function useCurrentLocation() {
    if(trip || lock.current) return null;
    try {
      const permission=await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) throw Error();
      const position=await Location.getLastKnownPositionAsync({maxAge:60000}) ?? await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
      if (lock.current) return null;
      const place={title:"Current location",coordinate:{latitude:position.coords.latitude,longitude:position.coords.longitude}};
      setPickup(place);
      setNotice("Pickup pinned · Choose a destination");
      return place;
    } catch {setNotice("Location unavailable. Search for a pickup instead."); return null;}
  }
  function share(role:"driver"|"viewer") {
    if (trip?.invites) void Share.share({message:webOrigin + "/#" + trip.id + "." + trip.invites[role]}).catch(() => setNotice("Could not open sharing."));
  }

  const fraction = trip ? progress(trip,now+clockOffset) : 0;
  const driverProgress = stage==="assigned" ? fraction : trip ? 1 : 0;
  const rideProgress = stage==="ride" ? fraction : stage==="checkout" || stage==="complete" ? 1 : 0;
  const approaching = stage==="assigned" || stage==="offered" || stage==="arrived";
  const road = ended || stage==="checkout" ? null : trip ? (approaching ? trip.candidate.approach : trip.road) : path;
  const activeRoute = useMemo(() => road?.points.map(coords) ?? [],[road]);
  const driverPosition = !trip || ended || stage==="scheduled" ? null :
    tripPose(trip,now+clockOffset).coordinate;
  const photo = trip ? "https://randomuser.me/api/portraits/men/"+(Number(trip.candidate.id.slice(-2))+40)+".jpg" : "";
  const driver:Driver = {name:trip?.driver ?? "",photo,plate:trip?.candidate.id ?? "",rating:"4.92",car:cars[vehicle]};
  return {stage,pickup,destination,vehicle,driver,driverProgress,rideProgress,notice,trip,ended,busy,clockOffset,
    rideId:trip?.id ?? "",assignedVehicleType:vehicle,tripFare:trip?.fare ?? null, fleet,nearby,
    assignedVehicleId:ended ? null : trip?.candidate.id ?? null,quotedFare:quoteFares?.[vehicle] ?? null,quoteFares,
    setPickup,setDestination,setVehicle,useCurrentLocation,bookRide,openTrip,share,act,
    markArrived:()=>act("arrive"),startRide:(pin?:string)=>act("start",{pin:pin ?? trip?.pin}),
    checkout:()=>act("checkout",{method:"wallet",walletKey:prefs.credit?.key}),finishRide,resetRide,driverPosition,activeRoute,showNotice:setNotice,retry:()=>setRetry(n=>n+1),
    heat:prefs.heat,toggleHeat:()=>update({heat:!prefs.heat})};
}
const RideContext = createContext<ReturnType<typeof useRideState>|null>(null);
export function RideProvider({children}:PropsWithChildren) {
  const state=useRideState();
  return <RideContext.Provider value={state}>{children}</RideContext.Provider>;
}
export function useRide() {
  const state=useContext(RideContext);
  if (!state) throw Error("Missing ride provider");
  return state;
}
