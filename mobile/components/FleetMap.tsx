import { memo, useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import MapView, { Marker, Polyline, type MapHandle, type LatLng } from "./MapSurface";
import type { useRide } from "../src/ride-context";
import type { usePreferences } from "../src/preferences";
import { tripPose, type FleetPlan } from "../src/fleet-motion";
import { pointAlong, type Point } from "../../shared/geo-client";
import type { Snapshot } from "../../shared/journey";

// Native bitmap markers share a decoded image per asset on Android. This avoids
// freezing partially loaded React subtrees when tracksViewChanges is disabled.
const fleetIcons = {
  cab: require("../assets/markers/cab.png"),
  auto: require("../assets/markers/auto.png"),
  bike: require("../assets/markers/bike.png"),
  bus: require("../assets/markers/bus.png"),
};
const driverIcons = {
  cab: require("../assets/markers/cab-active.png"),
  auto: require("../assets/markers/auto-active.png"),
  bike: require("../assets/markers/bike-active.png"),
  bus: require("../assets/markers/bus-active.png"),
};
const demandIcons = [
  require("../assets/markers/demand-0.png"),
  require("../assets/markers/demand-1.png"),
  require("../assets/markers/demand-2.png"),
];
const middle = { x: .5, y: .5 };
const feet = { x: .5, y: 49 / 60 };
const delta = { latitudeDelta: .032, longitudeDelta: .032 };
const coords = ([latitude, longitude]: Point) => ({ latitude, longitude });

// Only the booked marker updates at animation cadence. Keep the leg's original
// clock offset across polling responses so latency can't rewind the vehicle.
const DriverMarker = memo(function DriverMarker({ trip, offset }: { trip: Snapshot; offset: number }) {
  const [clock] = useState(offset);
  const [pose, setPose] = useState(() => tripPose(trip, Date.now() + clock));
  useEffect(() => {
    if (trip.stage !== "assigned" && trip.stage !== "ride") return;
    const timer = setInterval(() => {
      const next = tripPose(trip, Date.now() + clock);
      setPose(next);
      if (next.fraction >= 1) clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
  }, [trip, clock]);
  return <Marker coordinate={pose.coordinate} rotation={pose.heading} flat anchor={middle}
    image={driverIcons[trip.kind]} zIndex={30} title={trip.driver} description={trip.candidate.id}/>;
});

function trail(car: FleetPlan) {
  return Array.from({ length: 9 }, (_, i) => {
    const phase = (car.phase - i * .025 + 2) % 2;
    return coords(pointAlong(car.road, 1 - Math.abs(1 - phase)));
  });
}

type Props = {
  ride: ReturnType<typeof useRide>;
  prefs: ReturnType<typeof usePreferences>["prefs"];
  centerKey: number;
  sheetHeight: number;
};

export function FleetMap({ ride, prefs, centerKey, sheetHeight }: Props) {
  const { trip, stage, driverPosition, fleet, activeRoute: route } = ride;
  const atDestination = stage === "checkout" || stage === "complete";
  const pickup = atDestination && ride.destination ? ride.destination.coordinate : ride.pickup.coordinate;
  const waiting = ["search", "assigned", "arrived", "offered", "scheduled"].includes(stage);
  const approaching = stage === "assigned" || stage === "offered";
  const destination = approaching || atDestination || ride.ended ? null : ride.destination?.coordinate;
  const map = useRef<MapHandle>(null);
  const [ready, setReady] = useState(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [span, setSpan] = useState(delta.longitudeDelta);
  const { top } = useSafeAreaInsets();

  useEffect(() => {
    if (!ready || !size.width || !sheetHeight) return;
    // Fit only when the route or visible area changes. Fleet movement must
    // never fight a pinch or a pan. The map ends at the top of the ride sheet.
    const padding = Math.min(Math.round(size.height * .33), Math.round(top + 102));
    if (route.length > 1) {
      const points = [...route, pickup];
      if (destination) points.push(destination);
      map.current?.fitToCoordinates(points, {
        edgePadding: { top: padding, bottom: 38, left: 38, right: 38 }, animated: true,
      });
    } else {
      map.current?.animateToRegion({ ...pickup, ...delta }, 450);
    }
  }, [ready, size, sheetHeight, top, centerKey, pickup, destination, route]);

  // Prioritize the booking, then nearby vehicles, then demand. Measure
  // separation in screen units so zooming in reveals the hidden neighbors.
  const scale = size.width / Math.max(.000001, span);
  const vertical = scale / Math.max(.1, Math.cos(pickup.latitude * Math.PI / 180));
  const taken: { point: LatLng; radius: number }[] = [];
  function reserve(point: LatLng, radius: number) {
    if (taken.some(other => Math.hypot((other.point.longitude - point.longitude) * scale,
      (other.point.latitude - point.latitude) * vertical) < other.radius + radius)) return false;
    taken.push({ point, radius });
    return true;
  }
  if (driverPosition) taken.push({ point: driverPosition, radius: 31 });
  if (prefs.endpoints && waiting) taken.push({ point: pickup, radius: 39 });
  if (prefs.endpoints && destination) taken.push({ point: destination, radius: 14 });
  const visible = fleet.filter(car => car.available && car.id !== ride.assignedVehicleId &&
    reserve(coords(car.position), car.type === "bus" ? 22 : 17));
  const groups = prefs.heat ? fleet.flatMap((car, i) => {
    if (car.road.length < 2 || car.id === ride.assignedVehicleId) return [];
    // Opposite ends of cached street segments make stable curbside pickup sites.
    const point = coords(car.road[i % 2 ? 0 : car.road.length - 1]);
    return reserve(point, 25) ? [{ point, id: car.id, level: i % 3 }] : [];
  }) : [];

  return <MapView ref={map} style={[StyleSheet.absoluteFill, { bottom: sheetHeight }]}
    initialRegion={{ ...pickup, ...delta }}
    onMapReady={() => setReady(true)}
    onLayout={({ nativeEvent: { layout: { width, height } } }) =>
      setSize(old => old.width === width && old.height === height ? old : { width, height })}
    onRegionChangeComplete={region => setSpan(region.longitudeDelta)}
    >
    {prefs.trails && visible.map(car => car.road.length > 1 &&
      <Polyline key={"trail-"+car.id} strokeColor="#6ee7b780" strokeWidth={2} coordinates={trail(car)}/>)}
    {prefs.routes && route.length > 1 && <Polyline coordinates={route} strokeColor="#112d24" strokeWidth={7} lineCap="round" lineJoin="round"/>}
    {prefs.routes && route.length > 1 && <Polyline coordinates={route} strokeColor="#18cf84" strokeWidth={4} lineCap="round" lineJoin="round"/>}
    {groups.map(({ point, id, level }) => <Marker key={"demand-"+id} coordinate={point}
      anchor={{ x: .5, y: .6 }} image={demandIcons[level]} zIndex={1}
      title={["Low demand", "Busy", "High demand"][level]} description="Simulated passengers"/>)}
    {visible.map(car => <Marker key={car.id} image={fleetIcons[car.type]} title={car.id}
      coordinate={coords(car.position)} flat rotation={car.heading} anchor={middle} zIndex={5}/>)}
    {prefs.endpoints && destination && <Marker coordinate={destination} anchor={middle} zIndex={10}
      image={require("../assets/markers/dropoff.png")} title="Drop-off" description={ride.destination?.title}/>}
    {prefs.endpoints && waiting && <Marker coordinate={pickup} anchor={feet} zIndex={15}
      image={require("../assets/markers/pickup.png")} title="Passenger waiting" description={ride.pickup.title}/>}
    {trip && driverPosition && <DriverMarker key={[trip.id, trip.stage, trip.since, trip.candidate.id].join(":")}
      trip={trip} offset={ride.clockOffset}/>}
  </MapView>;
}
