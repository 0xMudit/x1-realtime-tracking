import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { DemoScreenFrame, ui } from "../../../components/DemoScreenFrame";
import { useRide } from "../../ride-context";
import { colors } from "../../theme";

export default function FleetScreen() {
  const ride = useRide();
  const assigned = ride.stage !== "search" && ride.stage !== "complete";
  return <DemoScreenFrame section="FLEET OPERATIONS">
    <ScrollView style={styles.panelScroll} contentContainerStyle={styles.panelContent} showsVerticalScrollIndicator={false}>
      <View style={ui.panel}>
        <View style={ui.row}><View style={styles.healthyDot} /><Text style={styles.healthy}>Delhi fleet simulation healthy</Text><Text style={styles.time}>JUST NOW</Text></View>
        <Text style={styles.heading}>Live fleet overview</Text>
        <Text style={ui.subtitle}>Location supply and illustrative request heat, updated on this device.</Text>
        <View style={styles.kpiGrid}>
          <Kpi label="VEHICLES ONLINE" value={assigned ? "29" : "30"} detail={assigned ? "1 assigned to trip" : "All synthetic"} />
          <Kpi label="ACTIVE DEMAND ZONES" value="6" detail="Illustrative only" />
          <Kpi label="ACTIVE TRIPS" value={assigned ? "1" : "0"} detail={ride.stage === "ride" ? "Ride moving" : "Browser session"} />
          <Kpi label="FLEET RADIUS" value="15 km" detail="Around pickup pin" />
        </View>
        <View style={styles.heatCard}><View><Text style={styles.heatTitle}>Request demand layer</Text><Text style={styles.heatSub}>{ride.heat ? "Heat zones visible on map" : "Heat zones hidden on map"}</Text></View><Pressable onPress={ride.toggleHeat} style={[styles.heatSwitch, ride.heat && styles.heatSwitchOn]}><Text style={styles.heatSwitchText}>{ride.heat ? "ON" : "OFF"}</Text></Pressable></View>
        <View style={styles.legendRow}><Legend dot="#e2d07b" label="Low demand" /><Legend dot="#f39a48" label="Busy" /><Legend dot="#ee5843" label="High" /></View>
        <View style={styles.eventCard}><Text style={styles.eventsTitle}>Operations activity</Text><View style={styles.eventRow}><Text style={styles.eventGlyph}>✓</Text><Text style={styles.eventText}>{assigned ? `Trip ${ride.stage} · ${ride.driver.name}` : "Fleet heartbeat · 30 synthetic vehicles"}</Text></View><View style={styles.eventRow}><Text style={styles.eventGlyph}>◉</Text><Text style={styles.eventText}>Passenger is {ride.stage === "assigned" || ride.stage === "arrived" ? "waiting at the pickup point" : "pinned to the selected pickup"}</Text></View><View style={styles.eventRow}><Text style={styles.eventGlyph}>◇</Text><Text style={styles.eventText}>No real vehicle or passenger location data</Text></View></View>
      </View>
    </ScrollView>
  </DemoScreenFrame>;
}

function Kpi({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <View style={styles.kpi}><Text style={styles.kpiLabel}>{label}</Text><Text style={styles.kpiValue}>{value}</Text><Text style={styles.kpiDetail}>{detail}</Text></View>;
}
function Legend({ dot, label }: { dot: string; label: string }) {
  return <View style={styles.legend}><View style={[styles.legendDot, { backgroundColor: dot }]} /><Text style={styles.legendText}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  panelScroll: { maxHeight: "70%", flexGrow: 0 },
  panelContent: { paddingBottom: 12 },
  healthyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  healthy: { flex: 1, color: "#a6ddb7", fontSize: 10, fontWeight: "700" },
  time: { color: colors.muted, fontSize: 8, fontWeight: "700", letterSpacing: 0.7 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "700" },
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpi: { width: "48%", minHeight: 83, flexGrow: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 9, padding: 10, backgroundColor: "#171a18" },
  kpiLabel: { color: colors.muted, fontSize: 8, fontWeight: "700", letterSpacing: 0.6 },
  kpiValue: { color: colors.text, marginTop: 5, fontSize: 19, fontWeight: "800" },
  kpiDetail: { color: "#909992", marginTop: 4, fontSize: 8 },
  heatCard: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1, borderColor: "#493a2a", borderRadius: 9, padding: 10, backgroundColor: "#201a14" },
  heatTitle: { color: "#eed2aa", fontSize: 10, fontWeight: "700" },
  heatSub: { color: "#a69580", marginTop: 4, fontSize: 8 },
  heatSwitch: { borderWidth: 1, borderColor: "#464640", borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  heatSwitchOn: { borderColor: "#845f38", backgroundColor: "#3b2c1b" },
  heatSwitchText: { color: "#f2bd79", fontSize: 8, fontWeight: "800" },
  legendRow: { flexDirection: "row", gap: 13 },
  legend: { flexDirection: "row", alignItems: "center", gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { color: "#a3aaa5", fontSize: 8 },
  eventCard: { gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  eventsTitle: { color: colors.text, fontSize: 10, fontWeight: "700" },
  eventRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  eventGlyph: { width: 15, color: colors.green, fontSize: 12, fontWeight: "800" },
  eventText: { flex: 1, color: "#b4bcb6", fontSize: 9 },
});
