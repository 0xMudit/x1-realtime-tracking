import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Link } from "expo-router";
import { DemoScreenFrame, ui } from "../../../components/DemoScreenFrame";
import { useRide } from "../../ride-context";
import { colors } from "../../theme";

export default function DriverScreen() {
  const ride = useRide();
  const active = ride.stage !== "search";
  const eta = Math.max(1, Math.ceil((1 - ride.driverProgress) * 14));
  const status = ride.stage === "assigned" ? `Heading to pickup · ${eta} sec` : ride.stage === "arrived" ? "At pickup · waiting for passenger" : ride.stage === "ride" ? `Passenger onboard · ${Math.round(ride.rideProgress * 100)}%` : ride.stage === "checkout" ? "Destination reached · checkout pending" : ride.stage === "complete" ? "Trip complete · demo settlement" : "Ready for a ride request";

  return <DemoScreenFrame section="DRIVER APP">
    <ScrollView style={styles.panelScroll} contentContainerStyle={styles.panelContent} showsVerticalScrollIndicator={false}>
      <View style={ui.panel}>
        <View style={ui.row}><View style={styles.onlineDot} /><Text style={styles.onlineText}>DRIVER DEMO · {active ? "ON TRIP" : "ONLINE"}</Text><Text style={styles.avatarLabel}>Guest driver</Text></View>
        <Text style={ui.title}>{active ? status : "Ready when you are."}</Text>
        <Text style={ui.subtitle}>Driver and passenger views share this local demo trip; nothing is dispatched to the real world.</Text>
        <View style={ui.notice}><View style={ui.noticeDot} /><Text style={ui.noticeText}>{ride.notice}</Text></View>

        {!active ? <View style={styles.emptyCard}>
          <Text style={styles.emptyGlyph}>➤</Text><Text style={styles.emptyTitle}>No active trip</Text><Text style={styles.emptyBody}>Create a guest booking in Passenger. It will appear here as a synthetic driver request.</Text>
          <Link href="/" asChild><Pressable style={ui.secondaryButton}><Text style={ui.secondaryText}>Open passenger screen</Text></Pressable></Link>
        </View> : <>
          <View style={styles.driverCard}>
            <Image accessibilityLabel={`Synthetic driver ${ride.driver.name}`} source={{ uri: ride.driver.photo }} style={styles.driverImage} />
            <View style={styles.driverIdentity}><Text style={styles.driverName}>{ride.driver.name}</Text><Text style={styles.driverRating}>★ {ride.driver.rating} · synthetic profile</Text><Text style={styles.driverVehicle}>{ride.driver.car} · {ride.driver.plate}</Text></View>
          </View>
          <View style={styles.tripRoute}>
            <View style={styles.routeLine}><View style={styles.pickupDot} /><View style={styles.dash} /><View style={styles.dropDot} /></View>
            <View style={styles.stopLabels}><View><Text style={styles.stopLabel}>PICKUP</Text><Text style={styles.stopName}>{ride.pickup.title}</Text></View><View><Text style={styles.stopLabel}>DROP-OFF</Text><Text style={styles.stopName}>{ride.destination?.title || "—"}</Text></View></View>
          </View>
          {ride.stage === "assigned" && <Pressable onPress={ride.markArrived} style={ui.button}><Text style={ui.buttonText}>I have arrived</Text><Text style={styles.arrow}>→</Text></Pressable>}
          {ride.stage === "arrived" && <View style={styles.waitingCard}><Text style={styles.waitingIcon}>♙</Text><Text style={styles.waitingText}>Passenger is at pickup · wait for them to tap Start ride.</Text></View>}
          {ride.stage === "ride" && <View style={styles.tripProgress}><Text style={styles.tripProgressLabel}>RIDE PROGRESS</Text><Text style={styles.tripProgressValue}>{Math.round(ride.rideProgress * 100)}%</Text><View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.round(ride.rideProgress * 100)}%` }]} /></View></View>}
          {ride.stage === "checkout" && <View style={styles.waitingCard}><Text style={styles.waitingIcon}>✓</Text><Text style={styles.waitingText}>You reached the drop-off · passenger checkout is pending.</Text></View>}
          {ride.stage === "complete" && <View style={styles.completeCard}><Text style={styles.completeCheck}>✓</Text><View><Text style={styles.completeTitle}>Trip settled</Text><Text style={styles.completeSub}>Demo fare · no real payment</Text></View><Text style={styles.fare}>₹{ride.vehicle === "cab" ? 248 : ride.vehicle === "auto" ? 116 : 82}</Text></View>}
          <Text style={styles.tripId}>TRIP {ride.rideId} · GUEST PASSENGER · DEMO MODE</Text>
        </>}
      </View>
    </ScrollView>
  </DemoScreenFrame>;
}

const styles = StyleSheet.create({
  panelScroll: { maxHeight: "70%", flexGrow: 0 },
  panelContent: { paddingBottom: 12 },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  onlineText: { flex: 1, color: "#9ddbb1", fontSize: 9, fontWeight: "800", letterSpacing: 0.8 },
  avatarLabel: { color: colors.muted, fontSize: 9 },
  emptyCard: { alignItems: "center", gap: 9, paddingVertical: 17, paddingHorizontal: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.line, borderRadius: 11 },
  emptyGlyph: { color: colors.green, fontSize: 26 },
  emptyTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  emptyBody: { maxWidth: 280, color: colors.muted, fontSize: 10, lineHeight: 15, textAlign: "center" },
  driverCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: "#171a18" },
  driverImage: { width: 50, height: 50, borderRadius: 25, backgroundColor: "#2e3430" },
  driverIdentity: { flex: 1 },
  driverName: { color: colors.text, fontSize: 12, fontWeight: "700" },
  driverRating: { color: "#d9bc70", marginTop: 4, fontSize: 9 },
  driverVehicle: { color: colors.muted, marginTop: 4, fontSize: 9 },
  tripRoute: { flexDirection: "row", gap: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, backgroundColor: "#171a18" },
  routeLine: { alignItems: "center", justifyContent: "space-between", paddingVertical: 3 },
  pickupDot: { width: 9, height: 9, borderWidth: 2, borderColor: "white", borderRadius: 5, backgroundColor: colors.green },
  dash: { flex: 1, minHeight: 20, marginVertical: 3, borderLeftWidth: 1, borderStyle: "dashed", borderColor: "#7d8980" },
  dropDot: { width: 9, height: 9, borderRadius: 2, backgroundColor: colors.red },
  stopLabels: { flex: 1, justifyContent: "space-between", gap: 14 },
  stopLabel: { color: colors.muted, fontSize: 8, fontWeight: "700", letterSpacing: 0.8 },
  stopName: { color: colors.text, marginTop: 4, fontSize: 11, fontWeight: "600" },
  arrow: { color: "#071e10", fontSize: 18, fontWeight: "800" },
  waitingCard: { flexDirection: "row", alignItems: "center", gap: 9, padding: 11, borderWidth: 1, borderColor: "#34533c", borderRadius: 9, backgroundColor: "#14231a" },
  waitingIcon: { color: "#8fe2aa", fontSize: 19 },
  waitingText: { flex: 1, color: "#d3ead9", fontSize: 10, lineHeight: 15 },
  tripProgress: { gap: 8, padding: 11, borderWidth: 1, borderColor: colors.line, borderRadius: 9, backgroundColor: "#171a18" },
  tripProgressLabel: { color: colors.muted, fontSize: 8, fontWeight: "700", letterSpacing: 1 },
  tripProgressValue: { color: colors.text, fontSize: 19, fontWeight: "800" },
  progressTrack: { height: 4, overflow: "hidden", borderRadius: 3, backgroundColor: "#303632" },
  progressFill: { height: 4, borderRadius: 3, backgroundColor: colors.green },
  completeCard: { flexDirection: "row", alignItems: "center", gap: 9, padding: 10, borderWidth: 1, borderColor: "#34533c", borderRadius: 9, backgroundColor: "#14231a" },
  completeCheck: { width: 26, height: 26, lineHeight: 26, borderRadius: 13, overflow: "hidden", backgroundColor: "#205337", color: "#b7efc8", textAlign: "center", fontWeight: "800" },
  completeTitle: { color: "#e3f7e9", fontSize: 10, fontWeight: "700" },
  completeSub: { color: "#9db1a2", marginTop: 3, fontSize: 9 },
  fare: { marginLeft: "auto", color: colors.text, fontSize: 14, fontWeight: "800" },
  tripId: { color: "#7e8982", fontSize: 8, textAlign: "center", letterSpacing: 0.6 },
});
