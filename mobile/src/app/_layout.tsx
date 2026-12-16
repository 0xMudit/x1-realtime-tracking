import "../convoy-location";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { RideProvider } from "../ride-context";
import { PreferencesProvider } from "../preferences";
import { GoogleAccountProvider } from "../google-account";
import { GestureHandlerRootView } from "react-native-gesture-handler";

export default function RootLayout() {
  return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider>
    <GoogleAccountProvider><PreferencesProvider><RideProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#090b0a" } }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </RideProvider></PreferencesProvider></GoogleAccountProvider>
  </SafeAreaProvider></GestureHandlerRootView>;
}
