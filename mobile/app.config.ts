import type { ExpoConfig } from "expo/config";
import { existsSync, readFileSync } from "node:fs";

const services = process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const androidPackage = "com.mudit.x1kashmir";
// Firebase uses the Web OAuth audience for ID tokens issued by Google on Android.
function googleClientId(): string | undefined {
  if (!existsSync(services)) return;
  const config = JSON.parse(readFileSync(services, "utf8"));
  for (const client of config.client ?? []) {
    if (client.client_info?.android_client_info?.package_name !== androidPackage) continue;
    for (const oauth of client.oauth_client ?? []) {
      if (oauth.client_type === 3) return oauth.client_id;
    }
  }
}

const plugins: ExpoConfig["plugins"] = [
  "expo-router",
  "expo-image",
  "expo-secure-store",
  "@maplibre/maplibre-react-native",
  // Build 3 failed inside WorkManager's reflective Room initialization.
  // Keep release classes intact while validating Android startup.
  ["expo-build-properties", { android: {
    enableMinifyInReleaseBuilds: false,
    enableShrinkResourcesInReleaseBuilds: false,
  } }],
  "@react-native-firebase/app",
  "@react-native-firebase/auth",
  "./with-android-auth.js",
  "@react-native-google-signin/google-signin",
  "@react-native-firebase/crashlytics",
  "./with-android-symbols.js",
  ["expo-location", {
    locationWhenInUsePermission: "Use your location for pickup or to share your position with your convoy when you choose.",
    locationAlwaysAndWhenInUsePermission: "Keep sharing your location with your convoy during this trip when your screen locks.",
    isIosBackgroundLocationEnabled: true, isAndroidBackgroundLocationEnabled: true,
    isAndroidForegroundServiceEnabled: true,
  }],
];

const config: ExpoConfig = {
  name: "X1 Kashmir",
  slug: "x1-kashmir",
  owner: "0xmudi",
  extra: { googleWebClientId: googleClientId(), eas: { projectId: "d164b366-712d-43c2-828f-66ade7c6955c" } },
  version: "1.0.4",
  orientation: "portrait",
  icon: "./assets/x1-icon.png",
  scheme: "x1kashmir",
  userInterfaceStyle: "dark",
  ios: { bundleIdentifier: "com.mudit.x1kashmir", supportsTablet: true },
  android: {
    package: androidPackage,
    googleServicesFile: services,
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
