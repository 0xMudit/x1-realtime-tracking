import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Linking, Pressable, StyleSheet } from "react-native";
import { Text } from "@/components/ui/text";
import { View } from "@/components/ui/view";
import { Card } from "@/components/ui/card";
import { MorePage } from "../../../../components/MorePage";
import { usePreferences } from "../../../preferences";
import { colors } from "../../../theme";
import { useGoogleAccount } from "../../../google-account";

const groups = [
  ["Ride tools", [
    ["options-outline", "Settings", "/more/settings"],
    ["car-outline", "Driver console", "/driver"],
    ["map-outline", "Fleet operations", "/fleet"],
  ]],
  ["Workspace", [
    ["navigate-outline", "Live tracking", "/more/web/live"],
    ["flash-outline", "Rush Hour", "/more/web/rush"],
    ["play-circle-outline", "Watch X1 in action", "/more/web/tour"],
    ["speedometer-outline", "Engineering", "/more/web/engineering"],
    ["pulse-outline", "Capacity lab", "/more/web/capacity"],
    ["git-network-outline", "Architecture", "/more/web/architecture"],
    ["book-outline", "Industry notes", "/more/web/research"],
    ["car-outline", "Full web ride demo", "/more/web/ride"],
  ]],
  ["Project", [
    ["shield-checkmark-outline", "Privacy and support", "/more/privacy"],
    ["help-circle-outline", "Open stories", "https://github.com/0xMudit/x1-realtime-tracking/issues"],
    ["logo-github", "Source code", "https://github.com/0xMudit/x1-realtime-tracking"],
  ]],
] as const;

export default function MoreScreen() {
  const { prefs, storageError } = usePreferences();
  const {user}=useGoogleAccount();
  const name=user ? user.displayName || "Google account" : prefs.name;
  return <MorePage root title="More" subtitle={storageError ? "Storage unavailable. Changes apply to this session." : name + " · Demo workspace"}>
    {groups.map(([title, rows]) => <View key={title}>
      <Text style={styles.section}>{title}</Text>
      <Card style={styles.group}>{rows.map(([icon, label, href], i) =>
        <Pressable key={href} accessibilityRole="link" accessibilityLabel={label}
          onPress={() => href.startsWith("https") ? void Linking.openURL(href) : router.navigate(href)}
          style={({ pressed }) => pressed && styles.pressed}>
          <View style={[styles.row, i > 0 && styles.line]}>
            <View style={styles.icon}><Ionicons name={icon} size={19} color={colors.green} /></View>
            <Text style={styles.label}>{label}</Text>
            <Ionicons name={href.startsWith("https") ? "open-outline" : "chevron-forward"} size={17} color={colors.muted} />
          </View>
        </Pressable>
      )}</Card>
    </View>)}
  </MorePage>;
}

const styles = StyleSheet.create({
  section: { marginTop: 24, marginBottom: 10, color: colors.muted, fontWeight: "600", fontSize: 13 },
  group: { backgroundColor: colors.panel, borderRadius: 18, overflow: "hidden", padding:0 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, marginHorizontal: 14, paddingVertical: 11, minHeight: 58 },
  icon: { width: 34, height: 34, borderRadius: 11, backgroundColor: "#1b3026", alignItems:"center", justifyContent:"center" },
  label: { color: colors.text, fontSize: 15, fontWeight:"500", flex: 1 },
  line: { borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  pressed: { backgroundColor: colors.greenSoft },
});
