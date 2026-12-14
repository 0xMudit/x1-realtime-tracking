import { memo, useEffect, useMemo, useRef } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import MapView, { Circle, Marker, Polyline, type LatLng, type MapViewProps } from "react-native-maps";
import type { VehicleKind } from "../src/ride-context";
import { colors } from "../src/theme";

const ART = {
  cab: require("../assets/cab-3d.webp"),
  auto: require("../assets/auto-3d.webp"),
  bus: require("../assets/bus-3d.webp"),
  bike: require("../assets/bike-3d.webp"),
};
const VEHICLE_TYPES = Array.from({ length: 30 }, (_, index): VehicleKind | "bus" => index < 5 ? "cab" : index < 10 ? "auto" : index < 15 ? "bus" : "bike");
const HOTSPOT_OFFSETS = [[0.018, 0.011], [-0.024, 0.016], [0.032, -0.009], [-0.014, -0.029], [0.043, 0.021], [-0.048, -0.012]];
const DELTA_LAT = 0.235;
const DELTA_LON = 0.26;

const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#242b32" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#a8b3bd" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#20262c" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#46515b" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#242b32" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#29333a" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38434d" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#20272d" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#59636c" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#34414a" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#111b23" }] },
];

type FleetMapProps = {
  center: LatLng;
  pickup: LatLng;
  destination: LatLng | null;
  driver: LatLng | null;
  vehicle: VehicleKind;
  route: LatLng[];
  assigned: boolean;
  heat: boolean;
  onReady?: MapViewProps["onMapReady"];
};

const StaticVehicle = memo(function StaticVehicle({ type, point }: { type: VehicleKind | "bus"; point: LatLng }) {
  return <Marker coordinate={point} tracksViewChanges={false} anchor={{ x: 0.5, y: 0.5 }}>
    <Image accessibilityLabel={`${type} vehicle`} source={ART[type]} resizeMode="contain" style={[styles.fleetVehicle, type === "bus" && styles.busVehicle]} />
  </Marker>;
});

function fleetPositions(center: LatLng) {
  return VEHICLE_TYPES.map((type, index) => {
    const angle = index * 2.399963;
    const radius = 1.4 + ((index * 7) % 13) * 0.96;
    const latitudeOffset = (Math.sin(angle) * radius) / 111;
    const longitudeOffset = (Math.cos(angle) * radius) / (111 * Math.cos(center.latitude * Math.PI / 180));
    return { type, point: { latitude: center.latitude + latitudeOffset, longitude: center.longitude + longitudeOffset } };
  });
}

export function FleetMap({ center, pickup, destination, driver, vehicle, route, assigned, heat, onReady }: FleetMapProps) {
  const mapRef = useRef<MapView>(null);
  const positions = useMemo(() => fleetPositions(center), [center]);

  useEffect(() => {
    mapRef.current?.animateToRegion({ ...center, latitudeDelta: DELTA_LAT, longitudeDelta: DELTA_LON }, 650);
  }, [center]);

  useEffect(() => {
    if (route.length > 1 && destination) {
      mapRef.current?.fitToCoordinates(route, { edgePadding: { top: 140, right: 54, bottom: 300, left: 54 }, animated: true });
    }
  }, [route, destination]);

  const hotspots = useMemo(() => HOTSPOT_OFFSETS.map(([longitudeOffset, latitudeOffset], index) => ({
    latitude: center.latitude + latitudeOffset,
    longitude: center.longitude + longitudeOffset,
    weight: 0.16 + (index % 4) * 0.05,
  })), [center]);

  return <MapView
    ref={mapRef}
    style={StyleSheet.absoluteFill}
    initialRegion={{ ...center, latitudeDelta: DELTA_LAT, longitudeDelta: DELTA_LON }}
    mapType="standard"
    customMapStyle={DARK_MAP_STYLE}
    showsCompass={false}
    showsScale={false}
    showsTraffic={false}
    showsUserLocation={false}
    onMapReady={onReady}
    toolbarEnabled={false}
    loadingEnabled
  >
    <Circle center={center} radius={15_000} strokeColor="#06c16755" strokeWidth={1} fillColor="#06c16708" lineDashPattern={[5, 8]} />
    {heat && hotspots.flatMap((spot, index) => [
      <Circle key={`heat-wide-${index}`} center={spot} radius={1_450 + (index % 3) * 450} strokeColor="transparent" fillColor={`rgba(255,104,53,${spot.weight * 0.21})`} />,
      <Circle key={`heat-mid-${index}`} center={spot} radius={850 + (index % 3) * 220} strokeColor="transparent" fillColor={`rgba(255,142,58,${spot.weight * 0.39})`} />,
      <Circle key={`heat-core-${index}`} center={spot} radius={350 + (index % 3) * 100} strokeColor="#ffd18a77" strokeWidth={1} fillColor={`rgba(255,87,58,${spot.weight * 0.72})`} />,
    ])}
    {positions.map(({ type, point }, index) => assigned && index === 0 ? null : <StaticVehicle key={`fleet-${index}`} type={type} point={point} />)}
    {route.length > 1 && <Polyline coordinates={route} strokeColor="#f1f8f3bb" strokeWidth={8} lineCap="round" lineJoin="round" />}
    {route.length > 1 && <Polyline coordinates={route} strokeColor={colors.green} strokeWidth={4} lineCap="round" lineJoin="round" />}
    {destination && <Marker coordinate={destination} tracksViewChanges={false} title="Drop-off" description="Destination">
      <View style={styles.destinationPin}><View /></View>
    </Marker>}
    <Marker coordinate={pickup} tracksViewChanges={false} title="Passenger waiting" description="Pickup point">
      <View style={styles.passengerMarker}>
        <View style={styles.passengerHead} />
        <View style={styles.passengerTorso} />
        <Text style={styles.passengerYou}>YOU</Text>
      </View>
    </Marker>
    {driver && <Marker coordinate={driver} tracksViewChanges={false} zIndex={10} title={assigned ? "Assigned driver" : "Your vehicle"}>
      <View style={styles.assignedMarker}>
        <Image accessibilityLabel={`${vehicle} assigned to this ride`} source={ART[vehicle]} resizeMode="contain" style={styles.assignedVehicle} />
        <View style={styles.assignedGlow} />
      </View>
    </Marker>}
  </MapView>;
}

const styles = StyleSheet.create({
  fleetVehicle: { width: 31, height: 28, shadowColor: "#000", shadowOpacity: 0.8, shadowRadius: 3, elevation: 3 },
  busVehicle: { width: 40, height: 30 },
  assignedVehicle: { width: 52, height: 45 },
  assignedMarker: { width: 60, height: 60, alignItems: "center", justifyContent: "center" },
  assignedGlow: { position: "absolute", width: 46, height: 46, borderWidth: 2, borderColor: colors.green, borderRadius: 23, backgroundColor: "#06c16724", zIndex: -1 },
  passengerMarker: { width: 50, height: 61, alignItems: "center", justifyContent: "flex-start", paddingTop: 4 },
  passengerHead: { width: 11, height: 11, borderRadius: 6, backgroundColor: "#fff", borderWidth: 1.5, borderColor: "#123521" },
  passengerTorso: { width: 7, height: 18, marginTop: -1, borderRadius: 4, backgroundColor: colors.green, borderColor: "#fff", borderWidth: 1 },
  passengerYou: { marginTop: 2, overflow: "hidden", paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5, backgroundColor: "#111e", color: colors.text, fontSize: 7, fontWeight: "800", letterSpacing: 0.7 },
  destinationPin: { width: 18, height: 18, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: "#fff", borderRadius: 9, backgroundColor: colors.red },
});
