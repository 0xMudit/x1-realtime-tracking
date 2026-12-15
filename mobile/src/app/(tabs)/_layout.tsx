import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../theme";

const tabs = [
  ["index", "Ride", "car-outline", "car"],
  ["convoy", "Convoy", "people-outline", "people"],
  ["activity", "Activity", "receipt-outline", "receipt"],
  ["account", "Account", "person-outline", "person"],
  ["more", "More", "grid-outline", "grid"],
] as const;

export default function TabLayout() {
  const inset = useSafeAreaInsets();
  const bottom = Math.max(8, inset.bottom);
  return <Tabs backBehavior="history" screenOptions={{
    headerShown: false, tabBarHideOnKeyboard: true,
    tabBarActiveTintColor: colors.green,
    tabBarInactiveTintColor: "#a9b2ac",
    tabBarStyle: { height: 58 + bottom, paddingTop: 6, paddingBottom: bottom, borderTopColor: colors.line, backgroundColor: "#101311" },
    tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
  }}>
    {tabs.map(([name, title, outline, active]) => <Tabs.Screen key={name} name={name} options={{
      title, tabBarIcon: ({ focused }) => <Ionicons name={focused ? active : outline} size={22} color={focused ? colors.green : "#a9b2ac"} />,
    }} />)}
    <Tabs.Screen name="driver" options={{href:null}}/>
    <Tabs.Screen name="fleet" options={{href:null}}/>
  </Tabs>;
}
