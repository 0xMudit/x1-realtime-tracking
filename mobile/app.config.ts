import type { ExpoConfig } from "expo/config";

const plugins: ExpoConfig["plugins"] = [
  "expo-router",
  "expo-secure-store",
  ["expo-location", {
    locationWhenInUsePermission: "Use your location for pickup or to share your position with your convoy when you choose.",
    locationAlwaysAndWhenInUsePermission: "Keep sharing your location with your convoy during this trip when your screen locks.",
    isIosBackgroundLocationEnabled: true, isAndroidBackgroundLocationEnabled: true,
    isAndroidForegroundServiceEnabled: true,
  }],
];

if (process.env.GOOGLE_MAPS_API_KEY) {
  plugins.push(["react-native-maps", { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY }]);
}

const config: ExpoConfig = {
  name: "X1 Kashmir",
  slug: "x1-kashmir",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/icon.png",
  scheme: "x1kashmir",
  userInterfaceStyle: "dark",
  ios: { bundleIdentifier: "com.mudit.x1kashmir", supportsTablet: true },
  android: {
    package: "com.mudit.x1kashmir",
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: "#E6F4FE",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
  },
  web: { favicon: "./assets/favicon.png" },
  plugins,
};

export default config;
