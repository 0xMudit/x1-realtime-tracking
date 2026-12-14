import { Image, StyleSheet, Text, View } from "react-native";
import type { Driver } from "../src/ride-context";

export function DriverAvatar({ driver, size = 48 }: { driver: Driver; size?: number }) {
  const initials = driver.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    {driver.photo ? <Image accessibilityLabel={`Synthetic driver ${driver.name}`} source={{ uri: driver.photo }} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} /> : <Text style={[styles.initials, { fontSize: Math.round(size * 0.32) }]}>{initials}</Text>}
    <View style={styles.online} />
  </View>;
}

const styles = StyleSheet.create({
  avatar: { alignItems: "center", justifyContent: "center", overflow: "hidden", backgroundColor: "#1b2b21", borderWidth: 1, borderColor: "#46624d" },
  initials: { color: "#c2f0ce", fontWeight: "800", letterSpacing: 0.3 },
  online: { position: "absolute", right: 0, bottom: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: "#101311", backgroundColor: "#06c167" },
});
