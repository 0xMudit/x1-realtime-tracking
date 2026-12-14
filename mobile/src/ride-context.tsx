import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import * as Location from "expo-location";
import type { LatLng } from "react-native-maps";

export type VehicleKind = "cab" | "auto" | "bike";
export type RideStage = "search" | "assigned" | "arrived" | "ride" | "checkout" | "complete";
export type Place = { title: string; subtitle?: string; coordinate: LatLng; approximate?: boolean };
export type Driver = { name: string; photo: string; plate: string; rating: string; car: string };

const DELHI: Place = { title: "Connaught Place", subtitle: "New Delhi", coordinate: { latitude: 28.6328, longitude: 77.2197 } };
const DEFAULT_DRIVER: Driver = { name: "Aarav Sharma", photo: "", plate: "DL 1C AB 4821", rating: "4.92", car: "White Hyundai Aura" };
const names = ["Aarav Sharma", "Rohit Verma", "Vikram Singh", "Arjun Mehta", "Karan Yadav"];
const OFFLINE_PLACES: Record<string, LatLng> = {
  "madan mahal": { latitude: 23.1553, longitude: 79.9006 },
  "madan mahal fort": { latitude: 23.1553, longitude: 79.9006 },
  "connaught place": { latitude: 28.6328, longitude: 77.2197 },
  "india gate": { latitude: 28.6129, longitude: 77.2295 },
  "red fort": { latitude: 28.6562, longitude: 77.2410 },
};

function fetchWithTimeout(url: string, timeoutMs = 4_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

type RideContextValue = {
  stage: RideStage;
  pickup: Place;
  destination: Place | null;
  vehicle: VehicleKind;
  driver: Driver;
  route: LatLng[];
  driverProgress: number;
  rideProgress: number;
  notice: string;
  rideId: string;
  assignedVehicleType: VehicleKind;
  driverPosition: LatLng | null;
  activeRoute: LatLng[];
  heat: boolean;
  toggleHeat: () => void;
  setPickup: (place: Place) => void;
  setDestination: (place: Place | null) => void;
  setVehicle: (kind: VehicleKind) => void;
  useCurrentLocation: () => Promise<Place | null>;
  bookRide: (pickupText: string, destinationText: string) => void;
  markArrived: () => void;
  startRide: () => void;
  checkout: () => void;
  resetRide: () => void;
  showNotice: (message: string) => void;
};

const RideContext = createContext<RideContextValue | null>(null);

function makeLine(a: LatLng, b: LatLng): LatLng[] {
  return Array.from({ length: 26 }, (_, index) => {
    const t = index / 25;
    const bend = Math.sin(t * Math.PI) * 0.005;
    return { latitude: a.latitude + (b.latitude - a.latitude) * t + bend, longitude: a.longitude + (b.longitude - a.longitude) * t - bend * 0.65 };
  });
}

function along(points: LatLng[], fraction: number): LatLng {
  if (!points.length) return DELHI.coordinate;
  const value = Math.min(0.9999, Math.max(0, fraction)) * (points.length - 1);
  const index = Math.floor(value), rest = value - index, from = points[index], to = points[Math.min(index + 1, points.length - 1)];
  return { latitude: from.latitude + (to.latitude - from.latitude) * rest, longitude: from.longitude + (to.longitude - from.longitude) * rest };
}

async function lookup(query: string, bias: LatLng): Promise<Place> {
  try {
    const params = new URLSearchParams({ q: query, limit: "1", lat: String(bias.latitude), lon: String(bias.longitude), lang: "en" });
    const response = await fetchWithTimeout(`https://photon.komoot.io/api/?${params}`);
    if (!response.ok) throw new Error("Place search unavailable");
    const data = await response.json() as { features?: { geometry: { coordinates: [number, number] }; properties: { name?: string; street?: string; city?: string } }[] };
    const first = data.features?.[0];
    if (!first) throw new Error("No matching place");
    return {
      title: [first.properties.name, first.properties.street].filter(Boolean).join(", ") || query,
      subtitle: first.properties.city || "Nearby",
      coordinate: { latitude: first.geometry.coordinates[1], longitude: first.geometry.coordinates[0] },
    };
  } catch {
    return approximatePlace(query, bias);
  }
}

function approximatePlace(query: string, bias: LatLng): Place {
  const normalized = query.trim().toLowerCase();
  const known = OFFLINE_PLACES[normalized];
  if (known) return { title: query.trim(), subtitle: "Approximate offline pin", coordinate: known, approximate: true };
  const seed = Array.from(normalized).reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7);
  const angle = (seed % 360) * Math.PI / 180;
  const radiusKm = 2 + (seed % 30) / 10;
  const lat = bias.latitude + Math.sin(angle) * radiusKm / 111;
  const lon = bias.longitude + Math.cos(angle) * radiusKm / (111 * Math.max(0.2, Math.cos(bias.latitude * Math.PI / 180)));
  return { title: query.trim(), subtitle: "Approximate offline pin", coordinate: { latitude: lat, longitude: lon }, approximate: true };
}

export function RideProvider({ children }: PropsWithChildren) {
  const [stage, setStage] = useState<RideStage>("search");
  const [pickup, setPickup] = useState<Place>(DELHI);
  const [destination, setDestination] = useState<Place | null>(null);
  const [vehicle, setVehicle] = useState<VehicleKind>("cab");
  const [assignedVehicleType, setAssignedVehicleType] = useState<VehicleKind>("cab");
  const [driver, setDriver] = useState<Driver>(DEFAULT_DRIVER);
  const [route, setRoute] = useState<LatLng[]>([]);
  const [driverProgress, setDriverProgress] = useState(0);
  const [rideProgress, setRideProgress] = useState(0);
  const [notice, setNotice] = useState("Guest ride demo · Delhi fleet is ready");
  const [rideId, setRideId] = useState("");
  const [heat, setHeat] = useState(true);
  const rideIdRef = useRef("");

  useEffect(() => {
    if (!destination) return;
    const controller = new AbortController();
    const coords = `${pickup.coordinate.longitude},${pickup.coordinate.latitude};${destination.coordinate.longitude},${destination.coordinate.latitude}`;
    fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("No road route")))
      .then((data: { routes?: { geometry?: { coordinates?: [number, number][] } }[] }) => {
        const points = data.routes?.[0]?.geometry?.coordinates;
        if (points?.length) setRoute(points.map(([longitude, latitude]) => ({ latitude, longitude })));
      }).catch(() => undefined);
    return () => controller.abort();
  }, [pickup.coordinate, destination]);

  useEffect(() => {
    if (stage !== "assigned") return;
    let progress = 0;
    const timer = setInterval(() => {
      progress = Math.min(1, progress + 0.07);
      setDriverProgress(progress);
      if (progress >= 1) {
        clearInterval(timer);
        setStage("arrived");
        setNotice(`${driver.name} is at the pickup · confirm the car before you start`);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [stage, driver.name]);

  useEffect(() => {
    if (stage !== "ride") return;
    let progress = 0;
    const timer = setInterval(() => {
      progress = Math.min(1, progress + 0.025);
      setRideProgress(progress);
      if (progress >= 1) {
        clearInterval(timer);
        setStage("checkout");
        setNotice("You arrived · review the fare and complete demo checkout");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  async function useCurrentLocation(): Promise<Place | null> {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== "granted") throw new Error("Location permission declined · choose your pickup manually");
      const last = await Location.getLastKnownPositionAsync({ maxAge: 60_000 });
      const position = last ?? await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const place: Place = { title: "Current location", subtitle: "Pickup pinned on map", coordinate: { latitude: position.coords.latitude, longitude: position.coords.longitude } };
      setPickup(place);
      setNotice("Pickup pinned · enter your destination");
      return place;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not read location · choose pickup manually");
      return null;
    }
  }

  function bookRide(pickupText: string, destinationText: string) {
    const typedPickup = pickupText.trim().toLowerCase() !== pickup.title.toLowerCase();
    const typedDestination = destinationText.trim().toLowerCase() !== destination?.title.toLowerCase();
    const nextPickup = typedPickup ? approximatePlace(pickupText, pickup.coordinate) : pickup;
    const nextDestination = typedDestination ? approximatePlace(destinationText, nextPickup.coordinate) : destination ?? approximatePlace(destinationText, nextPickup.coordinate);
    const index = Math.floor(Math.random() * names.length);
    const name = names[index];
    const rideKey = `X1-${String(Date.now()).slice(-6)}`;
    const typeName = vehicle === "cab" ? "White Hyundai Aura" : vehicle === "auto" ? "Green-yellow auto rickshaw" : "Black commuter motorcycle";

    rideIdRef.current = rideKey;
    setPickup(nextPickup);
    setDestination(nextDestination);
    setRoute(makeLine(nextPickup.coordinate, nextDestination.coordinate));
    setAssignedVehicleType(vehicle);
    setDriver({ name, photo: "", plate: `DL ${index + 1}C ${String.fromCharCode(65 + index)}B ${4100 + index * 137}`, rating: (4.78 + (index % 19) / 100).toFixed(2), car: typeName });
    setRideId(rideKey);
    setDriverProgress(0);
    setRideProgress(0);
    setStage("assigned");
    setNotice(typedPickup || typedDestination ? "Driver confirmed · refining approximate places in the background" : `${name} accepted · ${vehicle.toUpperCase()} driver is heading to pickup`);

    if (typedPickup || typedDestination) {
      void Promise.all([
        typedPickup ? lookup(pickupText, pickup.coordinate) : Promise.resolve(pickup),
        typedDestination ? lookup(destinationText, nextPickup.coordinate) : Promise.resolve(destination),
      ]).then(([resolvedPickup, resolvedDestination]) => {
        if (rideIdRef.current !== rideKey) return;
        const finalPickup = resolvedPickup ?? nextPickup;
        const finalDestination = resolvedDestination ?? nextDestination;
        setPickup(finalPickup);
        setDestination(finalDestination);
        setRoute(makeLine(finalPickup.coordinate, finalDestination.coordinate));
        setNotice(finalPickup.approximate || finalDestination.approximate
          ? "Place search unavailable · approximate demo pins are shown"
          : "Pickup and destination confirmed · route updated");
      });
    }

    void fetchWithTimeout("https://randomuser.me/api/?nat=in&gender=male&inc=name,picture&noinfo", 2_500)
      .then((response) => response.json() as Promise<{ results?: { name?: { first?: string; last?: string }; picture?: { large?: string } }[] }>)
      .then((result) => {
        const person = result.results?.[0];
        if (!person || rideIdRef.current !== rideKey) return;
        const remoteName = [person.name?.first, person.name?.last].filter(Boolean).join(" ");
        setDriver((current) => ({ ...current, name: remoteName || current.name, photo: person.picture?.large || "" }));
      })
      .catch(() => undefined);
  }

  function markArrived() {
    setDriverProgress(1);
    setStage("arrived");
    setNotice("Driver arrived · passenger can verify the vehicle and start the trip");
  }

  function startRide() {
    setRideProgress(0);
    setStage("ride");
    setNotice("Ride started · the vehicle is moving along the selected route");
  }

  function checkout() {
    setStage("complete");
    setNotice("Payment complete · demo receipt saved in this session");
  }

  function resetRide() {
    rideIdRef.current = "";
    setStage("search");
    setDestination(null);
    setRoute([]);
    setDriverProgress(0);
    setRideProgress(0);
    setRideId("");
    setNotice("Guest ride demo · Delhi fleet is ready");
  }

  const driverOrigin = useMemo(() => ({
    latitude: pickup.coordinate.latitude + 0.006,
    longitude: pickup.coordinate.longitude - 0.012,
  }), [pickup.coordinate]);
  const driverPosition = useMemo(() => {
    if (stage === "arrived") return pickup.coordinate;
    if (stage === "assigned") return along(makeLine(driverOrigin, pickup.coordinate), driverProgress);
    if (stage === "ride" || stage === "checkout" || stage === "complete") return along(route, rideProgress || 0.001);
    return null;
  }, [stage, pickup.coordinate, driverOrigin, driverProgress, route, rideProgress]);
  const activeRoute = stage === "assigned" ? makeLine(driverOrigin, pickup.coordinate) : route;

  const value: RideContextValue = {
    stage, pickup, destination, vehicle, driver, route, driverProgress, rideProgress, notice, rideId, assignedVehicleType,
    setPickup, setDestination, setVehicle, useCurrentLocation, bookRide, markArrived, startRide, checkout, resetRide,
    showNotice: setNotice, driverPosition, activeRoute,
    heat, toggleHeat: () => setHeat((value) => !value),
  };

  return <RideContext.Provider value={value}>{children}</RideContext.Provider>;
}

export function useRide() {
  const value = useContext(RideContext);
  if (!value) throw new Error("useRide must be used inside RideProvider");
  return value;
}
