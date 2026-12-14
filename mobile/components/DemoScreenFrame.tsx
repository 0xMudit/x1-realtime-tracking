import type { PropsWithChildren } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FleetMap } from "./FleetMap";
import { useRide } from "../src/ride-context";
import { colors } from "../src/theme";

type Props = PropsWithChildren<{ section: string }>;

export function DemoScreenFrame({ children, section }: Props) {
  const ride = useRide();
  return <View style={styles.root}>
    <FleetMap center={ride.pickup.coordinate} pickup={ride.pickup.coordinate} destination={ride.destination?.coordinate ?? null} driver={ride.driverPosition} vehicle={ride.assignedVehicleType} route={ride.activeRoute} assigned={ride.stage !== "search" && ride.stage !== "complete"} heat={ride.heat} />
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <View style={styles.brand}><View style={styles.brandMark}><Text style={styles.brandMarkText}>X</Text></View><View><Text style={styles.brandTitle}>X1 Kashmir</Text><Text style={styles.brandSub}>{section} · SYNTHETIC DEMO</Text></View></View>
        <Pressable accessibilityRole="button" accessibilityLabel={ride.heat ? "Turn off demand heat" : "Turn on demand heat"} style={[styles.heatButton, ride.heat && styles.heatButtonOn]} onPress={ride.toggleHeat}>
          <Text style={styles.heatButtonIcon}>◉</Text><Text style={styles.heatButtonText}>{ride.heat ? "HEAT ON" : "HEAT OFF"}</Text>
        </Pressable>
      </View>
      <View style={styles.content}>{children}</View>
      <Text style={styles.attribution}>© OpenStreetMap contributors · © CARTO</Text>
    </SafeAreaView>
  </View>;
}

export const ui = StyleSheet.create({
  panel: { borderWidth: 1, borderColor: "#343a36", borderRadius: 20, backgroundColor: "#101311f5", padding: 16, gap: 12, marginHorizontal: 12, marginBottom: 12 },
  sectionLabel: { color: colors.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1.5, textTransform: "uppercase" },
  title: { color: colors.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.5 },
  subtitle: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  button: { minHeight: 48, borderRadius: 11, backgroundColor: colors.green, justifyContent: "center", alignItems: "center", flexDirection: "row", gap: 8, paddingHorizontal: 14 },
  buttonText: { color: "#071e10", fontWeight: "800", fontSize: 14 },
  secondaryButton: { minHeight: 43, borderWidth: 1, borderColor: colors.line, borderRadius: 10, justifyContent: "center", alignItems: "center", paddingHorizontal: 13 },
  secondaryText: { color: colors.text, fontWeight: "600", fontSize: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  notice: { flexDirection: "row", gap: 8, alignItems: "flex-start", paddingHorizontal: 11, paddingVertical: 9, borderRadius: 10, backgroundColor: "#13231a", borderWidth: 1, borderColor: "#294535" },
  noticeDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.green, marginTop: 4 },
  noticeText: { flex: 1, color: "#c5e8d0", fontSize: 11, lineHeight: 16 },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  safe: { flex: 1 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 5, paddingBottom: 14 },
  brand: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#f2f3f2", justifyContent: "center", alignItems: "center" },
  brandMarkText: { color: "#101010", fontSize: 19, fontWeight: "900" },
  brandTitle: { color: colors.text, fontWeight: "700", fontSize: 14 },
  brandSub: { color: "#8e9992", marginTop: 3, fontSize: 8, fontWeight: "700", letterSpacing: 1 },
  heatButton: { minHeight: 34, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: "#101311dd" },
  heatButtonOn: { borderColor: "#725438", backgroundColor: "#261d14" },
  heatButtonIcon: { color: "#ffae61", fontSize: 13 },
  heatButtonText: { color: "#f1c18c", fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  content: { flex: 1, justifyContent: "flex-end" },
  attribution: { position: "absolute", right: 7, bottom: 3, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, backgroundColor: "#101311bb", color: "#c3d2c9", fontSize: 7 },
});
