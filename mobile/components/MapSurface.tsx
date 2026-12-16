import { requireOptionalNativeModule } from "expo";
import Constants, { ExecutionEnvironment } from "expo-constants";
import type { ComponentType, ReactNode, Ref } from "react";
import type { LayoutChangeEvent, StyleProp, ViewStyle } from "react-native";
import { Platform } from "react-native";
import type { LatLng, Region } from "react-native-maps";

export type { LatLng };
export type MapHandle = {
  animateToRegion(region: Region, duration: number): void;
  fitToCoordinates(
    points: LatLng[],
    options: {
      edgePadding: { top: number; left: number; right: number; bottom: number };
      animated: boolean;
    },
  ): void;
};
export type MapProps = {
  ref: Ref<MapHandle>;
  children: ReactNode;
  style: StyleProp<ViewStyle>;
  initialRegion: Region;
  onMapReady: () => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  onRegionChangeComplete?: (region: Region) => void;
};
export type MarkerProps = {
  coordinate: LatLng;
  title: string;
  description?: string;
  image?: number;
  pinColor?: string;
  rotation?: number;
  flat?: boolean;
  anchor?: { x: number; y: number };
  zIndex?: number;
};
export type PathProps = {
  coordinates: LatLng[];
  strokeColor: string;
  strokeWidth: number;
  lineCap?: "round";
  lineJoin?: "round";
};
type Renderer = {
  default: ComponentType<MapProps>;
  Marker: ComponentType<MarkerProps>;
  Polyline: ComponentType<PathProps>;
};

// Expo Go ships react-native-maps. Only load MapLibre's native bindings inside
// the standalone Android binary, where Google Cloud billing is unnecessary.
const standalone =
  Platform.OS === "android" && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
// A native texture thread failure terminates the process before a React error
// boundary can run. Keep older Android and unknown graphics stacks on tiles.
function selectRenderer(): Renderer {
  /* eslint-disable @typescript-eslint/no-require-imports */
  if (!standalone) return require("./PlatformSurface");
  const graphics = requireOptionalNativeModule<{ glesVersion: number }>("X1Graphics");
  if (Number(Platform.Version) <= 25 || (graphics?.glesVersion ?? 0) < 0x30000) {
    return require("./RasterSurface");
  }
  return require("./LibreSurface");
  /* eslint-enable @typescript-eslint/no-require-imports */
}
const renderer = selectRenderer();
export default renderer.default;
export const { Marker, Polyline } = renderer;
