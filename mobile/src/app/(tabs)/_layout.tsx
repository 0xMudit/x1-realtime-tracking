import { Tabs } from "expo-router";
import { Text } from "react-native";
import { colors } from "../../theme";

const glyphs: Record<string, string> = { convoy:"⇶", index: "⌖", driver: "➤", fleet: "▦" };

export default function TabLayout() {
  return <Tabs screenOptions={({ route }) => ({
    headerShown: false,
    tabBarActiveTintColor: colors.green,
    tabBarInactiveTintColor: "#8b938e",
    tabBarStyle: { height: 66, paddingTop: 7, paddingBottom: 7, borderTopColor: "#2b302d", backgroundColor: "#101311" },
    tabBarLabelStyle: { fontSize: 10, fontWeight: "600" },
    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20, fontWeight: "700" }}>{glyphs[route.name] ?? "·"}</Text>,
  })}>
    <Tabs.Screen name="index" options={{ title: "Passenger" }} />
    <Tabs.Screen name="convoy" options={{ title: "Convoy" }} />
    <Tabs.Screen name="driver" options={{ title: "Driver" }} />
    <Tabs.Screen name="fleet" options={{ title: "Fleet" }} />
  </Tabs>;
}
