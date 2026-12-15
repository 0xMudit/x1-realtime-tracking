import { searchRailStations } from "@/shared/rail-search";
import { cityLimitKm, distanceKm, type Point } from "@/shared/geo-client";
import type { NextRequest } from "next/server";

const RADIUS_KM = cityLimitKm;
function coordinate(value: string | null, limit: number) {
  if (!value || !/^-?\d+(\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) && Math.abs(number) <= limit ? number : null;
}

// Photon expects minLon,minLat,maxLon,maxLat. At the poles or date line,
// use the exact distance check below without a bounding box.
function searchBox(lat: number, lon: number): string | null {
  const rad = Math.PI / 180;
  const angular = RADIUS_KM / 6371;
  const dLat = angular / rad;
  if (Math.abs(lat) + dLat >= 90) return null;
  const dLon = Math.asin(Math.min(1, Math.sin(angular) / Math.cos(lat * rad))) / rad;
  if (lon - dLon < -180 || lon + dLon > 180) return null;
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map((n) => n.toFixed(6)).join(",");
}

export async function GET(request: NextRequest) {
  const service = request.nextUrl.pathname.split("/").at(-1);
  const query = request.nextUrl.searchParams;
  const photon = (process.env.X1_PHOTON_URL || "https://photon.komoot.io").replace(/\/$/, "");
  const osrm = (process.env.X1_OSRM_URL || "https://router.project-osrm.org").replace(/\/$/, "");
  let target: string;
  let center: Point | null = null;
  let nearby = false;
  if (service === "search" || service === "reverse" || service === "city") {
    const lat = coordinate(query.get("lat"), 90), lon = coordinate(query.get("lon"), 180);
    if (lat === null || lon === null) return Response.json({ error: "Valid coordinates required" }, { status: 400 });
    center = [lat, lon];
    const params = new URLSearchParams({ lang: "en", lat: String(lat), lon: String(lon) });
    if(service==="city") {
      params.set("layer","city");
      params.set("limit","1");
    }
    if (service === "search") {
      const q = query.get("q")?.trim() || "";
      const scope = query.get("scope") || "nearby";
      if (q.length < 2 || q.length > 200 || !["nearby", "discover"].includes(scope)) return Response.json({ error: "Invalid search" }, { status: 400 });
      nearby = scope === "nearby";
      if (/\b(railway|rail|station|junction|jn|stn|rly)\b/i.test(q)) {
        const stations = searchRailStations(q, lat, lon, nearby ? RADIUS_KM : Infinity);
        if (stations.length) return Response.json({ features: stations }, { headers: { "Cache-Control": "no-store" } });
      }
      params.set("q", q);
      params.set("limit", "20");
      params.set("zoom", "12");
      params.set("location_bias_scale", "0.05");
      const box = nearby ? searchBox(lat, lon) : null;
      if (box) params.set("bbox", box);
    }
    target = photon + "/" + (service === "search" ? "api" : "reverse") + "/?" + params;
  } else if (service === "route") {
    const points = (query.get("coordinates") || "").split(";");
    if (points.length < 2 || points.length > 20 || points.some((point) => {
      const parts = point.split(",");
      return parts.length !== 2 || coordinate(parts[0], 180) === null || coordinate(parts[1], 90) === null;
    })) return Response.json({ error: "Invalid route coordinates" }, { status: 400 });
    const steps = query.get("steps") === "true";
    const params = new URLSearchParams({ geometries: "geojson", overview: steps ? "false" : "full", steps: String(steps), alternatives: "false", continue_straight: "false" });
    target = osrm + "/route/v1/driving/" + points.join(";") + "?" + params;
  } else return Response.json({ error: "Unknown service" }, { status: 404 });
  try {
    const response = await fetch(target, { signal: AbortSignal.timeout(12000), cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("Geographic service unavailable");
    const data = await response.json();
    if (nearby && center && Array.isArray(data.features)) {
      const origin = center;
      data.features = data.features.filter((f: { geometry?: { coordinates?: number[] } }) => {
        const p = f.geometry?.coordinates;
        return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) && distanceKm(origin, [p[1], p[0]]) <= RADIUS_KM;
      });
    }
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Geographic service unavailable" }, { status: 502 });
  }
}
