import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform } from "react-native";

// Register before the router loads any screens. Expo Go has no Firebase bridge.
if (Platform.OS === "android" && !__DEV__ &&
    Constants.executionEnvironment !== ExecutionEnvironment.StoreClient) {
  try {
    const { getCrashlytics, log } = require("@react-native-firebase/crashlytics");
    log(getCrashlytics(), "Starting Android app");
  } catch {
    // A missing diagnostics bridge must never prevent startup.
    console.warn("Crash reporting unavailable");
  }
}

require("expo-router/entry");
