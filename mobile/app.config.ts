import type { ExpoConfig } from "expo/config";

const plugins: ExpoConfig["plugins"] = [
  "expo-router",
  "expo-image",
  "expo-secure-store",
  "@maplibre/maplibre-react-native",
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
  owner: "0xmudi",
  extra: { eas: { projectId: "d164b366-712d-43c2-828f-66ade7c6955c" } },
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/x1-icon.png",
  scheme: "x1kashmir",
  userInterfaceStyle: "dark",
  ios: { bundleIdentifier: "com.mudit.x1kashmir", supportsTablet: true },
  android: {
    package: "com.mudit.x1kashmir",
    versionCode: 1,
    blockedPermissions: [
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
    predictiveBackGestureEnabled: false,
    adaptiveIcon: {
      backgroundColor: "#111715",
      foregroundImage: "./assets/x1-foreground.png",
    },
  },
  web: { favicon: "./assets/favicon.png" },
  plugins,
};

export default config;
