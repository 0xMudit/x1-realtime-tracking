import {
  Camera,
  Map,
  Marker as Pin,
  GeoJSONSource,
  Layer,
  type CameraRef,
} from "@maplibre/maplibre-react-native";
import { useImperativeHandle, useRef, useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { LatLng, MapProps, MarkerProps, PathProps } from "./MapSurface";

const styleURL = "https://tiles.openfreemap.org/styles/dark";
const position = (p: LatLng): [number, number] => [p.longitude, p.latitude];
const zoom = (width: number, span: number) =>
  Math.min(18, Math.max(1, Math.log2((width * 360) / (512 * span))));

export default function LibreSurface({
  ref,
  style,
  children,
  initialRegion,
  onMapReady,
  onLayout,
  onRegionChangeComplete,
}: MapProps) {
  const camera = useRef<CameraRef>(null);
  const width = useWindowDimensions().width;
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [initial] = useState(() => ({
    center: position(initialRegion),
    zoom: zoom(width, initialRegion.longitudeDelta),
  }));
  useImperativeHandle(
    ref,
    () => ({
      animateToRegion(region, duration) {
        camera.current?.easeTo({
          center: position(region),
          zoom: zoom(width, region.longitudeDelta),
          duration,
        });
      },
      fitToCoordinates(points, { edgePadding, animated }) {
        if (!points.length) return;
        const xs = points.map((p) => p.longitude),
          ys = points.map((p) => p.latitude);
        const west = Math.min(...xs),
          south = Math.min(...ys),
          east = Math.max(...xs),
          north = Math.max(...ys);
        const duration = animated ? 380 : 0;
        if (Math.max(east - west, north - south) < 0.001) {
          camera.current?.easeTo({ center: [(west + east) / 2, (north + south) / 2], zoom: 16, duration });
          return;
        }
        camera.current?.fitBounds([west, south, east, north], {
          padding: edgePadding,
          duration,
          easing: "ease",
        });
      },
    }),
    [width],
  );
  return (
    <View style={style} onLayout={onLayout}>
      <Map
        key={attempt}
        style={StyleSheet.absoluteFill}
        // TextureView is more compatible across Android GPU drivers than the
        // default GLSurfaceView, especially when the map is layered beneath
        // React Native sheets and controls.
        androidView="texture"
        mapStyle={styleURL}
        touchRotate={false}
        touchPitch={false}
        compass={false}
        attribution
        logo={false}
        attributionPosition={{ bottom: 6, right: 8 }}
        onDidFinishLoadingMap={() => {
          setFailed(false);
          onMapReady();
        }}
        onDidFailLoadingMap={() => setFailed(true)}
        onRegionDidChange={({ nativeEvent: { bounds, center } }) =>
          onRegionChangeComplete?.({
            longitude: center[0],
            latitude: center[1],
            longitudeDelta: Math.abs(bounds[2] - bounds[0]),
            latitudeDelta: Math.abs(bounds[3] - bounds[1]),
          })
        }
      >
        <Camera ref={camera} initialViewState={initial} maxZoom={19} />
        {children}
      </Map>
      <Text pointerEvents="none" style={styles.credit}>
        OpenFreeMap · © OpenMapTiles · © OpenStreetMap
      </Text>
      {failed && (
        <Pressable
          accessibilityRole="button"
          style={styles.retry}
          onPress={() => {
            setFailed(false);
            retry((n) => n + 1);
          }}
        >
          <Text style={{ color: "white" }}>Map unavailable · Tap to retry</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Marker({
  coordinate,
  anchor,
  image,
  title,
  description,
  pinColor,
  rotation = 0,
  zIndex,
}: MarkerProps) {
  const size = image ? Image.resolveAssetSource(image) : null;
  const offset = anchor ? (0.5 - anchor.y) * (size?.height ?? 0) : 0;
  return (
    <Pin
      lngLat={position(coordinate)}
      offset={[0, offset]}
      style={{ zIndex }}
      onPress={() => Alert.alert(title, description)}
    >
      {image && size ? (
        <Image
          source={image}
          accessibilityLabel={title}
          style={{ width: size.width, height: size.height, transform: [{ rotate: rotation + "deg" }] }}
        />
      ) : (
        <View accessible accessibilityLabel={title} style={[styles.pin, { backgroundColor: pinColor }]} />
      )}
    </Pin>
  );
}
export function Polyline({ coordinates, strokeColor, strokeWidth }: PathProps) {
  if (coordinates.length < 2) return null;
  const color = strokeColor.slice(0, 7);
  const alpha = strokeColor.length === 9 ? parseInt(strokeColor.slice(7), 16) / 255 : 1;
  return (
    <GeoJSONSource data={{ type: "LineString", coordinates: coordinates.map(position) }}>
      <Layer
        type="line"
        paint={{ "line-color": color, "line-width": strokeWidth, "line-opacity": alpha }}
        layout={{ "line-cap": "round", "line-join": "round" }}
      />
    </GeoJSONSource>
  );
}
const styles = StyleSheet.create({
  credit: {
    position: "absolute",
    left: 4,
    bottom: 5,
    fontSize: 10,
    color: "#e3ebe6",
    backgroundColor: "#111a",
    padding: 3,
    maxWidth: "84%",
  },
  retry: {
    position: "absolute",
    top: "48%",
    alignSelf: "center",
    backgroundColor: "#15251e",
    padding: 15,
    borderRadius: 12,
  },
  pin: { width: 23, height: 23, borderRadius: 12, borderWidth: 3, borderColor: "white" },
});
