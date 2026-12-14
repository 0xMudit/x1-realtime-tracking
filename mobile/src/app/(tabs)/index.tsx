import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ImageStyle } from "react-native";
import { DemoScreenFrame, ui } from "../../../components/DemoScreenFrame";
import { useRide, type Place, type VehicleKind } from "../../ride-context";
import { colors } from "../../theme";

const rides: { kind: VehicleKind; title: string; description: string; base: number; icon: string }[] = [
  { kind: "cab", title: "X1 Cab", description: "4 seats · comfortable", base: 248, icon: "▰" },
  { kind: "auto", title: "X1 Auto", description: "3 seats · quick through traffic", base: 116, icon: "◩" },
  { kind: "bike", title: "X1 Bike", description: "1 seat · fastest pickup", base: 82, icon: "♢" },
];

function estimateFare(kind: VehicleKind, origin: Place, destination: Place | null) {
  const base = rides.find((item) => item.kind === kind)!.base;
  if (!destination) return base;
  const lat = (destination.coordinate.latitude - origin.coordinate.latitude) * 111;
  const lon = (destination.coordinate.longitude - origin.coordinate.longitude) * 85;
  const km = Math.max(1.2, Math.sqrt(lat * lat + lon * lon));
  return Math.round((base + km * (kind === "cab" ? 21 : kind === "auto" ? 11 : 7)) / 5) * 5;
}

function PlaceInput({ label, value, placeholder, icon, onFocus, onChange, onUseLocation }: {
  label: string; value: string; placeholder: string; icon: string;
  onFocus: () => void; onChange: (text: string) => void; onUseLocation?: () => void;
}) {
  return <View style={styles.inputRow}>
    <View style={[styles.routeDot, label === "Drop-off" && styles.dropDot]} />
    <View style={styles.inputCopy}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput accessibilityLabel={label} value={value} onFocus={onFocus} onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#858c88" style={styles.input} returnKeyType="search" autoCorrect={false} />
    </View>
    {onUseLocation ? <Pressable accessibilityRole="button" accessibilityLabel="Use my current location" onPress={onUseLocation} hitSlop={10} style={styles.fieldAction}><Text style={styles.fieldActionText}>⌖</Text></Pressable> : <Text style={styles.fieldGlyph}>{icon}</Text>}
  </View>;
}

export default function PassengerScreen() {
  const ride = useRide();
  const [pickupText, setPickupText] = useState(ride.pickup.title);
  const [destinationText, setDestinationText] = useState(ride.destination?.title ?? "");
  const [focus, setFocus] = useState<"pickup" | "destination" | null>(null);
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [suggestionsFor, setSuggestionsFor] = useState("");
  const [busy, setBusy] = useState(false);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!focus) return;
    const query = focus === "pickup" ? pickupText : destinationText;
    if (query.trim().length < 3) return;
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q: query, limit: "5", lat: String(ride.pickup.coordinate.latitude), lon: String(ride.pickup.coordinate.longitude), lang: "en" });
        const response = await fetch(`https://photon.komoot.io/api/?${params}`);
        const data = await response.json() as { features?: { geometry: { coordinates: [number, number] }; properties: { name?: string; street?: string; city?: string } }[] };
        const matches = (data.features ?? []).map((item) => ({
          title: [item.properties.name, item.properties.street].filter(Boolean).join(", ") || query,
          subtitle: item.properties.city || "Nearby place",
          coordinate: { latitude: item.geometry.coordinates[1], longitude: item.geometry.coordinates[0] },
        }));
        setSuggestions(matches);
        setSuggestionsFor(query);
      } catch { setSuggestions([]); setSuggestionsFor(query); }
    }, 320);
    return () => { if (debounce.current) clearTimeout(debounce.current); };
  }, [focus, pickupText, destinationText, ride.pickup.coordinate]);

  const query = focus === "pickup" ? pickupText : destinationText;
  const visibleSuggestions = suggestionsFor === query ? suggestions : [];
  const fare = useMemo(() => estimateFare(ride.vehicle, ride.pickup, ride.destination), [ride.vehicle, ride.pickup, ride.destination]);

  function choosePlace(place: Place) {
    if (focus === "pickup") { ride.setPickup(place); setPickupText(place.title); }
    else { ride.setDestination(place); setDestinationText(place.title); }
    setFocus(null);
  }

  async function chooseCurrentLocation() {
    const place = await ride.useCurrentLocation();
    if (place) { setPickupText(place.title); setFocus("destination"); }
  }

  async function confirmRide() {
    if (!destinationText.trim() || busy) return;
    setBusy(true);
    await ride.bookRide(pickupText, destinationText);
    setBusy(false);
  }

  function bookAgain() {
    ride.resetRide();
    setDestinationText("");
    setFocus(null);
  }

  const stageLine = ride.stage === "assigned" ? `Driver arriving · ${Math.max(1, Math.ceil((1 - ride.driverProgress) * 14))} sec` : ride.stage === "arrived" ? "Driver is waiting at pickup" : ride.stage === "ride" ? `On the way · ${Math.round(ride.rideProgress * 100)}% complete` : ride.stage === "checkout" ? "Destination reached" : "Ride complete";

  return <DemoScreenFrame section="PASSENGER">
    <ScrollView style={styles.panelScroll} contentContainerStyle={styles.panelContent} keyboardShouldPersistTaps="always" showsVerticalScrollIndicator={false}>
      <View style={ui.panel}>
        <View style={ui.row}>
          <View style={styles.guestAvatar}><Text style={styles.guestInitial}>G</Text></View>
          <View style={styles.guestCopy}><Text style={styles.guestTitle}>Guest passenger</Text><Text style={styles.guestSubtitle}>No account needed · demo ride only</Text></View>
          <View style={styles.livePill}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View>
        </View>
        <View style={ui.notice}><View style={ui.noticeDot} /><Text style={ui.noticeText}>{ride.notice}</Text></View>

        {ride.stage === "search" ? <>
          <Text style={styles.panelHeading}>Where are you headed?</Text>
          <View style={styles.placesBox}>
            <PlaceInput label="Pickup" value={pickupText} placeholder="Choose a pickup point" icon="⌖" onFocus={() => setFocus("pickup")} onChange={(text) => { setPickupText(text); setFocus("pickup"); }} onUseLocation={chooseCurrentLocation} />
            <View style={styles.routeDash} />
            <PlaceInput label="Drop-off" value={destinationText} placeholder="Search a destination" icon="⌕" onFocus={() => setFocus("destination")} onChange={(text) => { setDestinationText(text); setFocus("destination"); }} />
            {focus && visibleSuggestions.length > 0 && <View style={styles.suggestionList}>{visibleSuggestions.map((place, index) => <Pressable key={`${place.title}-${index}`} onPress={() => choosePlace(place)} style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}>
              <Text style={styles.suggestionPin}>⌖</Text><View style={styles.suggestionCopy}><Text style={styles.suggestionTitle} numberOfLines={1}>{place.title}</Text><Text style={styles.suggestionSub}>{place.subtitle}</Text></View>
            </Pressable>)}</View>}
          </View>
          <View style={styles.rideSectionHeading}><Text style={styles.panelHeading}>Choose a ride</Text><Text style={styles.nearbyLabel}>Nearby</Text></View>
          <View style={styles.rideList}>{rides.map((item) => <Pressable key={item.kind} accessibilityRole="radio" accessibilityState={{ selected: ride.vehicle === item.kind }} onPress={() => ride.setVehicle(item.kind)} style={[styles.rideOption, ride.vehicle === item.kind && styles.rideOptionActive]}>
            <View style={[styles.rideIcon, item.kind === "cab" ? styles.rideIcon_cab : item.kind === "auto" ? styles.rideIcon_auto : styles.rideIcon_bike]}><Text style={[styles.rideIconText, item.kind === "auto" && styles.autoIconText]}>{item.icon}</Text></View>
            <View style={styles.rideCopy}><Text style={styles.rideName}>{item.title}</Text><Text style={styles.rideDescription}>{item.description}</Text></View>
            <Text style={styles.ridePrice}>₹{estimateFare(item.kind, ride.pickup, ride.destination)}</Text>
            <View style={[styles.radio, ride.vehicle === item.kind && styles.radioActive]}>{ride.vehicle === item.kind && <View style={styles.radioDot} />}</View>
          </Pressable>)}</View>
          <View style={styles.fareRow}><View><Text style={styles.fareLabel}>Estimated fare</Text><Text style={styles.fareHint}>Illustrative · no charge</Text></View><Text style={styles.fareValue}>₹{fare}</Text></View>
          <Pressable disabled={busy || !destinationText.trim()} onPress={confirmRide} style={({ pressed }) => [ui.button, (busy || !destinationText.trim()) && styles.disabledButton, pressed && styles.buttonPressed]}>
            {busy ? <ActivityIndicator color="#071e10" size="small" /> : <><Text style={ui.buttonText}>Confirm {rides.find((item) => item.kind === ride.vehicle)?.title}</Text><Text style={styles.arrow}>→</Text></>}
          </Pressable>
          <Text style={styles.smallFootnote}>30 synthetic vehicles · 15 km fleet radius · demand is illustrative</Text>
        </> : <>
          <View style={styles.activeTripHeader}><Text style={ui.sectionLabel}>RIDE · {ride.rideId}</Text><Text style={styles.activeTripTitle}>{stageLine}</Text><Text style={ui.subtitle}>{ride.pickup.title} → {ride.destination?.title}</Text></View>
          <View style={styles.driverCard}>
            <Image accessibilityLabel={`Synthetic driver ${ride.driver.name}`} source={{ uri: ride.driver.photo }} onError={() => undefined} style={styles.driverImage as ImageStyle} />
            <View style={styles.driverCopy}><Text style={styles.driverName}>{ride.driver.name}</Text><Text style={styles.driverRating}>★ {ride.driver.rating} · synthetic Indian driver</Text><Text style={styles.driverCar}>{ride.driver.car}</Text></View>
            <View style={styles.plate}><Text style={styles.plateText}>{ride.driver.plate}</Text></View>
          </View>
          {ride.stage === "assigned" && <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round(ride.driverProgress * 100)}%` }]} /></View>}
          {ride.stage === "ride" && <View style={styles.progressTrack}><View style={[styles.progressFill, styles.rideProgress, { width: `${Math.round(ride.rideProgress * 100)}%` }]} /></View>}
          {ride.stage === "arrived" && <View style={styles.waitingCard}><Text style={styles.waitingIcon}>♙</Text><View style={styles.waitingCopy}><Text style={styles.waitingTitle}>You&apos;re at the pickup point</Text><Text style={styles.waitingSub}>Verify the car and plate before starting.</Text></View><Text style={styles.verifiedCheck}>✓</Text></View>}
          {ride.stage === "arrived" && <Pressable onPress={ride.startRide} style={ui.button}><Text style={ui.buttonText}>Start ride</Text><Text style={styles.arrow}>→</Text></Pressable>}
          {ride.stage === "ride" && <Text style={styles.movingCaption}>●  Location updates are simulated once per second</Text>}
          {ride.stage === "checkout" && <View style={styles.checkoutCard}><View style={styles.fareRow}><Text style={styles.fareLabel}>Demo fare</Text><Text style={styles.fareValue}>₹{fare}</Text></View><View style={styles.paymentRow}><Text style={styles.paymentGlyph}>▤</Text><Text style={styles.paymentLabel}>Demo card · •••• 4242</Text><Text style={styles.paymentBadge}>SIMULATED</Text></View><Pressable onPress={ride.checkout} style={ui.button}><Text style={ui.buttonText}>Pay ₹{fare} · Checkout</Text><Text style={styles.arrow}>→</Text></Pressable></View>}
          {ride.stage === "complete" && <><View style={styles.receipt}><Text style={styles.receiptCheck}>✓</Text><View><Text style={styles.receiptTitle}>Payment complete</Text><Text style={styles.receiptSub}>Synthetic receipt · X1-0428 · ₹{fare}</Text></View></View><Pressable onPress={bookAgain} style={ui.button}><Text style={ui.buttonText}>Book another ride</Text><Text style={styles.arrow}>→</Text></Pressable></>}
          {!(["complete"].includes(ride.stage)) && <Pressable onPress={() => { ride.resetRide(); setDestinationText(""); setFocus(null); }} style={styles.cancelButton}><Text style={styles.cancelText}>Cancel demo ride</Text></Pressable>}
        </>}
        <Text style={styles.mapCredit}>OpenStreetMap + CARTO · Synthetic positions only</Text>
      </View>
    </ScrollView>
  </DemoScreenFrame>;
}

const styles = StyleSheet.create({
  panelScroll: { maxHeight: "76%", flexGrow: 0 },
  panelContent: { paddingTop: 4, paddingBottom: 12 },
  guestAvatar: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: "#224d33" },
  guestInitial: { color: "#9be5b4", fontSize: 15, fontWeight: "800" },
  guestCopy: { flex: 1 },
  guestTitle: { color: colors.text, fontSize: 12, fontWeight: "700" },
  guestSubtitle: { color: colors.muted, marginTop: 3, fontSize: 9 },
  livePill: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, backgroundColor: "#16291d" },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green },
  liveText: { color: "#9fe0b4", fontSize: 8, fontWeight: "800", letterSpacing: 0.7 },
  panelHeading: { color: colors.text, fontSize: 15, fontWeight: "700" },
  placesBox: { position: "relative", borderWidth: 1, borderColor: colors.line, borderRadius: 11, backgroundColor: "#171a18", paddingHorizontal: 11, paddingVertical: 3 },
  inputRow: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 10 },
  inputCopy: { flex: 1 },
  fieldLabel: { color: "#929a95", fontSize: 9, marginBottom: 2 },
  input: { color: colors.text, minHeight: 25, paddingHorizontal: 0, paddingVertical: 0, fontSize: 12 },
  fieldGlyph: { color: "#98a19b", fontSize: 20, paddingHorizontal: 3 },
  fieldAction: { width: 32, height: 34, alignItems: "center", justifyContent: "center" },
  fieldActionText: { color: "#9da9a1", fontSize: 23 },
  routeDot: { width: 10, height: 10, borderWidth: 2, borderColor: "#fff", borderRadius: 5, backgroundColor: colors.green },
  dropDot: { borderRadius: 2, backgroundColor: colors.red },
  routeDash: { height: 14, marginLeft: 4, borderLeftWidth: 1, borderStyle: "dashed", borderColor: "#77817a" },
  suggestionList: { position: "absolute", top: "100%", left: 20, right: 0, zIndex: 50, overflow: "hidden", borderRadius: 9, borderWidth: 1, borderColor: "#3a433d", backgroundColor: "#171a18", elevation: 10 },
  suggestion: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 48, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#303632", paddingHorizontal: 10 },
  suggestionPressed: { backgroundColor: "#242b26" },
  suggestionPin: { color: "#95d9aa", fontSize: 18 },
  suggestionCopy: { flex: 1 },
  suggestionTitle: { color: colors.text, fontSize: 11 },
  suggestionSub: { color: colors.muted, marginTop: 3, fontSize: 9 },
  rideSectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 4 },
  nearbyLabel: { color: colors.muted, fontSize: 9 },
  rideList: { gap: 6 },
  rideOption: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: "#303632", borderRadius: 9, paddingHorizontal: 8, backgroundColor: "#151816" },
  rideOptionActive: { borderColor: "#4d765c", backgroundColor: "#17251c" },
  rideIcon: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: "#2a2f2b" },
  rideIcon_cab: { backgroundColor: "#2b3032" },
  rideIcon_auto: { backgroundColor: "#382e18" },
  rideIcon_bike: { backgroundColor: "#192f43" },
  rideIconText: { color: "#eef2ef", fontSize: 18, fontWeight: "800" },
  autoIconText: { color: "#f1c44c" },
  rideCopy: { flex: 1 },
  rideName: { color: colors.text, fontSize: 11, fontWeight: "700" },
  rideDescription: { color: colors.muted, marginTop: 3, fontSize: 9 },
  ridePrice: { color: colors.text, fontSize: 11, fontWeight: "700" },
  radio: { width: 14, height: 14, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#737a75", borderRadius: 7 },
  radioActive: { borderWidth: 4, borderColor: colors.green, backgroundColor: "#f2fff6" },
  radioDot: { display: "none" },
  fareRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#2b302d" },
  fareLabel: { color: "#ddd", fontSize: 11 },
  fareHint: { color: colors.muted, marginTop: 3, fontSize: 8 },
  fareValue: { color: colors.text, fontSize: 17, fontWeight: "800" },
  disabledButton: { opacity: 0.45 },
  buttonPressed: { opacity: 0.84 },
  arrow: { color: "#071e10", fontSize: 18, fontWeight: "800" },
  smallFootnote: { color: "#828b85", fontSize: 8, textAlign: "center" },
  activeTripHeader: { gap: 7 },
  activeTripTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  driverCard: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 9, borderWidth: 1, borderColor: "#363d38", borderRadius: 10, padding: 9, backgroundColor: "#171a18" },
  driverImage: { width: 46, height: 46, borderRadius: 23, backgroundColor: "#303632" },
  driverCopy: { flex: 1 },
  driverName: { color: colors.text, fontSize: 11, fontWeight: "700" },
  driverRating: { color: "#d8bd70", marginTop: 3, fontSize: 9 },
  driverCar: { color: colors.muted, marginTop: 3, fontSize: 9 },
  plate: { borderWidth: 1, borderColor: "#5c543a", borderRadius: 5, backgroundColor: "#282419", paddingHorizontal: 6, paddingVertical: 5 },
  plateText: { color: "#ead891", fontSize: 8, fontWeight: "700" },
  progressTrack: { height: 4, overflow: "hidden", borderRadius: 3, backgroundColor: "#303632" },
  progressFill: { height: 4, borderRadius: 3, backgroundColor: colors.amber },
  rideProgress: { backgroundColor: colors.green },
  waitingCard: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#34533c", borderRadius: 9, padding: 10, backgroundColor: "#14231a" },
  waitingIcon: { color: "#8ae0a6", fontSize: 23 },
  waitingCopy: { flex: 1 },
  waitingTitle: { color: "#ddf5e4", fontSize: 10, fontWeight: "700" },
  waitingSub: { color: "#a6b8ab", marginTop: 3, fontSize: 9 },
  verifiedCheck: { color: colors.green, fontSize: 17, fontWeight: "800" },
  movingCaption: { color: "#b7dbc3", fontSize: 9 },
  checkoutCard: { gap: 10 },
  paymentRow: { flexDirection: "row", alignItems: "center", gap: 7, padding: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 8, backgroundColor: "#171a18" },
  paymentGlyph: { color: "#cbd4ce", fontSize: 15 },
  paymentLabel: { flex: 1, color: "#dfe4e0", fontSize: 10 },
  paymentBadge: { color: "#adbcaf", fontSize: 7, fontWeight: "700" },
  receipt: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderWidth: 1, borderColor: "#34533c", borderRadius: 9, backgroundColor: "#14231a" },
  receiptCheck: { width: 27, height: 27, lineHeight: 27, overflow: "hidden", borderRadius: 14, backgroundColor: "#1d5835", color: "#b4f2c6", fontSize: 16, fontWeight: "800", textAlign: "center" },
  receiptTitle: { color: "#def5e4", fontSize: 11, fontWeight: "700" },
  receiptSub: { color: "#9bad9f", marginTop: 3, fontSize: 9 },
  cancelButton: { alignItems: "center", padding: 6 },
  cancelText: { color: "#a1a7a3", fontSize: 9 },
  mapCredit: { color: "#78827c", fontSize: 7, textAlign: "center" },
});
