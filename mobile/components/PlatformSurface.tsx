import MapView, { UrlTile } from "react-native-maps";
import type { MapProps } from "./MapSurface";
export { Marker, Polyline } from "react-native-maps";

const CARTO_KEY = process.env.EXPO_PUBLIC_CARTO_BASEMAP_KEY?.trim();

const DARK_MAP_STYLE = [
  { elementType: "geometry", stylers: [{ color: "#242b32" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#a8b3bd" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#20262c" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#46515b" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#242b32" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#29333a" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#38434d" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#20272d" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#59636c" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#34414a" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#111b23" }] },
];

export default function PlatformSurface({ ref, children, ...props }: MapProps) {
  return (
    <MapView
      {...props}
      ref={(instance) => {
        if (typeof ref === "function") ref(instance);
        else if (ref) ref.current = instance;
      }}
      userInterfaceStyle="dark"
      scrollEnabled
      zoomEnabled
      rotateEnabled
      pitchEnabled
      moveOnMarkerPress={false}
      mapType={CARTO_KEY ? "none" : "standard"}
      customMapStyle={CARTO_KEY ? undefined : DARK_MAP_STYLE}
      showsCompass={false}
      showsScale={false}
      showsTraffic={false}
      showsUserLocation={false}
      toolbarEnabled={false}
      loadingEnabled
    >
      {CARTO_KEY && (
        <UrlTile
          urlTemplate={`https://basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`}
          maximumZ={19}
          tileSize={256}
          zIndex={0}
        />
      )}
      {children}
    </MapView>
  );
}
