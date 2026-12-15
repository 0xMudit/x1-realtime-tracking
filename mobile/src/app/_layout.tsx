import "../convoy-location";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { RideProvider } from "../ride-context";

export default function RootLayout() {
  return <SafeAreaProvider>
    <RideProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#090b0a" } }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </RideProvider>
  </SafeAreaProvider>;
}
