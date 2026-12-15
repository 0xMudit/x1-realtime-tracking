import { StyleSheet } from "react-native";
import { Activity, Footprints, MapPinned, Route, Timer, type LucideIcon } from "lucide-react-native";
import { View } from "./ui/view";
import { Text } from "./ui/text";
import { Switch } from "./ui/switch";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { usePreferences } from "../src/preferences";
import { colors } from "../src/theme";

const layers = [
  ["heat", "Demand heat", Activity, colors.amber],
  ["routes", "Ride route", Route, colors.green],
  ["trails", "Vehicle trails", Footprints, colors.blue],
  ["endpoints", "Pickup & drop-off", MapPinned, colors.red],
] as const;

type ToggleProps = {
  label: string;
  icon: LucideIcon;
  tint: string;
  value: boolean;
  onChange: (next: boolean) => void;
};

export function SettingToggle({ label, icon: Icon, tint, value, onChange }: ToggleProps) {
  return <View style={styles.row}>
    <View style={[styles.icon, { backgroundColor: tint + "19" }]}><Icon color={tint} size={18}/></View>
    <Text style={styles.label}>{label}</Text>
    <View style={{ paddingTop: 8 }}>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange}
        trackColor={{ false: "#49524e", true: "#1bc47c" }}/>
    </View>
  </View>;
}

export function MapSettings() {
  const { prefs, update } = usePreferences();
  return <View style={styles.body}>
    <Card style={styles.layers}>
      {layers.map(([key, label, icon, tint], index) =>
        <View key={key} style={index > 0 && styles.divider}>
          <SettingToggle label={label} icon={icon} tint={tint} value={prefs[key]}
            onChange={value => update({ [key]: value })}/>
          {key === "heat" && prefs.heat && <View style={styles.legend}>
            {["Low", "Busy", "High"].map((name, i) => <View key={name} style={styles.key}>
              <View style={[styles.dot, { backgroundColor: ["#ffcf53", "#ff892e", "#ff4833"][i] }]}/>
              <Text style={styles.legendText}>{name}</Text>
            </View>)}
          </View>}
        </View>)}
    </Card>
    <Card style={styles.speed}>
      <View style={{ flexDirection: "row", gap: 9, alignItems: "center" }}>
        <Timer color={colors.green} size={19}/><Text style={styles.label}>Fleet speed</Text>
      </View>
      <View style={styles.segments}>
        {[1, 2, 5, 10].map(speed => <Button key={speed} size="sm" style={styles.speedButton}
          accessibilityState={{ selected: prefs.speed === speed }}
          variant={speed === prefs.speed ? "default" : "secondary"} onPress={() => update({ speed })}>
          {speed + "×"}
        </Button>)}
      </View>
      <Text style={styles.help}>Only nearby traffic speeds up. Your ride stays in sync with the driver.</Text>
    </Card>
  </View>;
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingVertical: 14 },
  layers: { paddingHorizontal: 14, paddingVertical: 3, backgroundColor: colors.panelRaised },
  row: { flexDirection: "row", alignItems: "center", gap: 11, minHeight: 55, paddingVertical: 5 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  label: { flex: 1, fontSize: 15, color: colors.text, fontWeight: "500" },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  legend: { flexDirection: "row", gap: 15, marginLeft: 43, paddingBottom: 14, flexWrap: "wrap" },
  key: { flexDirection: "row", alignItems: "center", gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 12, color: "#c5cdc9" },
  speed: { gap: 12, padding: 15, backgroundColor: colors.panelRaised },
  segments: { flexDirection: "row", gap: 6 },
  speedButton: { flex: 1, paddingHorizontal: 2, minHeight: 42 },
  help: { fontSize: 13, lineHeight: 19, color: colors.muted },
});
