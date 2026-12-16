import { Image as Tile } from "expo-image";
import { createContext, useContext, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Alert, Image, Linking, PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Polyline as Line } from "react-native-svg";
import type { LatLng, MapProps, MarkerProps, PathProps } from "./MapSurface";

// Web Mercator in world units. Tiles, paths and markers use the same transform.
const xOf = (lng: number) => (lng + 180) / 360;
const yOf = (lat: number) =>
  (1 - Math.asinh(Math.tan(Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI / 180)) / Math.PI) / 2;
const latOf = (y: number) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
const zoom = (z: number) => Math.max(1, Math.min(19, Math.floor(z)));
const scale = (z: number) => 256 * 2 ** z;
const wrap = (d: number) => d - Math.round(d);
const headers = { "User-Agent": "X1Kashmir/1.0 (com.mudit.x1kashmir; https://x1-kashmir.vercel.app)" };
type Camera = { x: number; y: number; z: number };
const Frame = createContext({ x: 0, y: 0, z: 1, width: 0, height: 0 });
function project(p: LatLng, frame: Camera & { width: number; height: number }) {
  return [
    frame.width / 2 + wrap(xOf(p.longitude) - frame.x) * scale(frame.z),
    frame.height / 2 + (yOf(p.latitude) - frame.y) * scale(frame.z),
  ];
}

function Basemap({ x, y, z, width, height }: Camera & { width: number; height: number }) {
  const count = 2 ** z;
  const left = Math.round(x * scale(z) - width / 2);
  const top = Math.round(y * scale(z) - height / 2);
  const tiles = [];
  for (let i = Math.floor(left / 256); i * 256 < left + width; i++) {
    for (let j = Math.max(0, Math.floor(top / 256)); j < count && j * 256 < top + height; j++) {
      const path = [z, ((i % count) + count) % count, j].join("/");
      tiles.push(<Tile key={z + "/" + i + "/" + j}
        source={{ uri: "https://tile.openstreetmap.org/" + path + ".png", headers }}
        cachePolicy="memory-disk"
        style={{ position: "absolute", left: i * 256 - left, top: j * 256 - top, width: 256, height: 256 }} />);
    }
  }
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.72 }]}>{tiles}</View>;
}

export default function RasterSurface({
  ref, style, initialRegion, onLayout, onMapReady, onRegionChangeComplete, children,
}: MapProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<Camera>(() => ({
    x: xOf(initialRegion.longitude), y: yOf(initialRegion.latitude), z: 14,
  }));
  const { width, height } = size;
  const { x, y, z } = camera;
  const ready = useRef(false);
  useImperativeHandle(ref, () => ({
    animateToRegion(r) {
      setCamera({ x: xOf(r.longitude), y: yOf(r.latitude),
        z: zoom(Math.log2(width * 360 / (256 * r.longitudeDelta))) });
    },
    fitToCoordinates(points, { edgePadding: p }) {
      if (!points.length) return;
      const origin = xOf(points[0].longitude);
      const xs = points.map(pt => origin + wrap(xOf(pt.longitude) - origin));
      const ys = points.map(pt => yOf(pt.latitude));
      const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
      const fit = Math.min(Math.max(1, width - p.left - p.right) / (r - l),
        Math.max(1, height - p.top - p.bottom) / (b - t));
      const z = Math.min(17, zoom(Math.log2(fit / 256)));
      setCamera({ z, x: (l + r + (p.right - p.left) / scale(z)) / 2,
        y: (t + b + (p.bottom - p.top) / scale(z)) / 2 });
    },
  }), [width, height]);
  useEffect(() => {
    if (!width || !height) return;
    if (!ready.current) {
      ready.current = true;
      setCamera(prev => ({ ...prev, z: zoom(Math.log2(width * 360 / (256 * initialRegion.longitudeDelta))) }));
      onMapReady();
    }
    const half = height / (2 * scale(z));
    onRegionChangeComplete?.({ longitude: wrap(x - 0.5) * 360, latitude: latOf(y),
      longitudeDelta: width * 360 / scale(z), latitudeDelta: latOf(y - half) - latOf(y + half) });
  }, [width, height, x, y, z, initialRegion.longitudeDelta, onMapReady, onRegionChangeComplete]);
  const [drag] = useState(() => {
    let lastX = 0, lastY = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > 6,
      onPanResponderGrant: () => { lastX = lastY = 0; },
      onPanResponderMove: (_, g) => {
        const dx = g.dx - lastX, dy = g.dy - lastY;
        lastX = g.dx;
        lastY = g.dy;
        setCamera(prev => ({ x: prev.x - dx / scale(prev.z),
          y: Math.max(0, Math.min(1, prev.y - dy / scale(prev.z))), z: prev.z }));
      },
    });
  });
  const frame = { ...camera, ...size };
  return <View style={[style, { overflow: "hidden", backgroundColor: "#192321" }]}
    {...drag.panHandlers} onLayout={e => {
      const { width, height } = e.nativeEvent.layout;
      setSize({ width, height });
      onLayout?.(e);
    }}>
    {width > 0 && height > 0 && <Frame.Provider value={frame}>
      <Basemap {...frame} />
      {children}
      <View style={{ position: "absolute", right: 10, bottom: 32, zIndex: 50, backgroundColor: "#11201ff2", borderRadius: 12 }}>
        {[1, -1].map(n => <Pressable key={n} accessibilityRole="button" accessibilityLabel={n > 0 ? "Zoom in" : "Zoom out"}
          onPress={() => setCamera(prev => ({ ...prev, z: zoom(prev.z + n) }))}>
          <Text style={{ width: 44, lineHeight: 44, fontSize: 22, textAlign: "center", color: "white" }}>{n > 0 ? "+" : "−"}</Text>
        </Pressable>)}
      </View>
      <Text accessibilityRole="link" onPress={() => void Linking.openURL("https://www.openstreetmap.org/copyright")}
        style={{ position: "absolute", bottom: 4, left: 4, zIndex: 51, backgroundColor: "#111e", color: "white", fontSize: 11, padding: 3 }}>
        © OpenStreetMap contributors
      </Text>
    </Frame.Provider>}
  </View>;
}

export function Marker({ coordinate, image, title, description, pinColor, anchor, rotation = 0, zIndex }: MarkerProps) {
  const frame = useContext(Frame);
  const [x, y] = project(coordinate, frame);
  const size = image ? Image.resolveAssetSource(image) : null;
  const width = size?.width ?? 22, height = size?.height ?? 22;
  if (x < -width || x > frame.width + width || y < -height || y > frame.height + height) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={() => Alert.alert(title, description)}
    style={{ position: "absolute", left: x - width * (anchor?.x ?? 0.5), top: y - height * (anchor?.y ?? 0.5), zIndex }}>
    {image ? <Image source={image} style={{ width, height, transform: [{ rotate: rotation + "deg" }] }} /> :
      <View style={{ width, height, borderRadius: 11, backgroundColor: pinColor ?? "#18cf84", borderColor: "white", borderWidth: 3 }} />}
  </Pressable>;
}
export function Polyline({ coordinates, strokeColor, strokeWidth }: PathProps) {
  const frame = useContext(Frame);
  if (coordinates.length < 2) return null;
  return <Svg pointerEvents="none" width={frame.width} height={frame.height} style={StyleSheet.absoluteFill}>
    <Line points={coordinates.map(p => project(p, frame).join(",")).join(" ")}
      stroke={strokeColor} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </Svg>;
}
