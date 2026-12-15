import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, Polyline } from "react-native-maps";
import { describe, type Board, type Fix } from "../../shared/convoy";
import { ui, mint } from "./ConvoyControls";

const coords = (f: Fix) => ({ latitude: f.lat, longitude: f.lng });
export function ConvoyMap({ board, viewer }: { board: Board; viewer: boolean }) {
  const map = useRef<MapView>(null);
  const pinned = board.people.flatMap((p) => (p.fix ? [{ ...p, fix: p.fix }] : []));
  const pins = pinned.map((p) => coords(p.fix));
  if (board.stop?.fix) pins.push(coords(board.stop.fix));
  const fit = () => {
    if (pins.length === 1)
      map.current?.animateToRegion({ ...pins[0], latitudeDelta: 0.018, longitudeDelta: 0.018 }, 250);
    else if (pins.length)
      map.current?.fitToCoordinates(pins, {
        edgePadding: { top: 70, right: 44, bottom: 46, left: 44 },
        animated: true,
      });
  };
  // Keep the user's zoom and pan during GPS updates. Reframe when someone joins the map or a stop moves.
  const group = JSON.stringify([pinned.map((p) => p.id), board.stop?.fix]);
  const previous = useRef(group);
  useEffect(() => {
    if (previous.current !== group) {
      previous.current = group;
      fit();
    }
  });
  if (!pins.length)
    return (
      <View style={[styles.frame, { alignItems: "center", justifyContent: "center", gap: 8, padding: 18 }]}>
        <View style={styles.halo}>
          <View style={styles.pin} />
        </View>
        <Text style={ui.label}>No locations yet</Text>
        <Text style={[ui.hint, { textAlign: "center", maxWidth: 280 }]}>
          {viewer
            ? "People will appear here when they share their location."
            : "Share your location below or wait for someone in the group to share."}
        </Text>
      </View>
    );
  return (
    <View style={styles.frame}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        userInterfaceStyle="dark"
        onMapReady={fit}
        initialRegion={{ ...pins[0], latitudeDelta: 0.04, longitudeDelta: 0.04 }}
      >
        {pinned.map((p) => (
          <Marker
            key={p.id}
            coordinate={coords(p.fix)}
            title={p.name}
            description={describe(p, board)}
            pinColor={board.now - p.fix.at > 75000 ? "#929d9a" : p.role === "Lead" ? "#27cf85" : "#548ee9"}
          />
        ))}
        {pinned.map((p) =>
          p.trail?.length ? (
            <Polyline
              key={"trail" + p.id}
              coordinates={[...p.trail, p.fix].map(coords)}
              strokeColor="#29b778"
              strokeWidth={3}
            />
          ) : null,
        )}
        {board.stop?.fix && (
          <Marker coordinate={coords(board.stop.fix)} title={board.stop.name} pinColor="#fdad4e" />
        )}
      </MapView>
      <Pressable
        accessibilityRole="button"
        onPress={fit}
        style={({ pressed }) => [styles.fit, pressed && { opacity: 0.75 }]}
      >
        <Text style={[ui.label, { fontSize: 14 }]}>Recenter</Text>
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { flex: 1, minHeight: 200, backgroundColor: "#14201d" },
  fit: {
    position: "absolute",
    right: 14,
    top: 14,
    backgroundColor: "#101613f5",
    borderColor: "#45504b",
    borderWidth: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: "center",
  },
  halo: {
    height: 54,
    width: 54,
    borderRadius: 27,
    backgroundColor: "#204938",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  pin: {
    height: 20,
    width: 20,
    borderRadius: 10,
    backgroundColor: mint,
    borderWidth: 3,
    borderColor: "#e5fff0",
  },
});
