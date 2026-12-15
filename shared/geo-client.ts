// Fallback guard for long intercity trips. The fleet itself follows city extents.
export const cityLimitKm = 100;
export type Point = [number, number]; // latitude, longitude
type LngLat = [number, number];
type Feature = { geometry: { coordinates: LngLat }; properties: { name?: string; street?: string; city?: string; district?: string; county?: string; state?: string; country?: string } };
export type Place = { point: Point; name: string; city?: string };
type Leg = { distance: number; duration: number; steps?: { geometry?: { coordinates: LngLat[] } }[] };
type RoadResponse = { code: string; routes?: { distance: number; duration: number; geometry?: { coordinates: LngLat[] }; legs: Leg[] }[] };
export type RoadPath = { points: Point[]; distance: number; duration: number };

export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function offset(point: Point, km: number, bearing: number): Point {
  const rad = Math.PI / 180, angular = km / 6371, lat = point[0] * rad, lon = point[1] * rad;
  const nextLat = Math.asin(Math.sin(lat) * Math.cos(angular) + Math.cos(lat) * Math.sin(angular) * Math.cos(bearing));
  const nextLon = lon + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat), Math.cos(angular) - Math.sin(lat) * Math.sin(nextLat));
  return [nextLat / rad, ((nextLon / rad + 540) % 360) - 180];
}

export async function searchPlaces(q: string, bias: Point, signal?: AbortSignal, scope: "nearby" | "discover" = "nearby"): Promise<Place[]> {
  const params = new URLSearchParams({ q, lat: String(bias[0]), lon: String(bias[1]), scope });
  const response = await fetch(`/api/geo/search?${params}`, { signal: signal ?? AbortSignal.timeout(9000) });
  if (!response.ok) throw new Error("Place search is unavailable");
  const data = await response.json() as { features?: Feature[] };
  return (data.features ?? []).filter((f) => Array.isArray(f.geometry?.coordinates) && (scope === "discover" || distanceKm([f.geometry.coordinates[1], f.geometry.coordinates[0]], bias) <= cityLimitKm)).map(({ geometry, properties: p }) => ({
    point: [geometry.coordinates[1], geometry.coordinates[0]] as Point,
    name: [...new Set([p.name, p.street, p.city, p.state].filter(Boolean))].join(", ") || q,
    city: p.city || p.district || p.county || p.state,
  })).sort((a, b) => {
    const rail = /\b(railway|rail|station|junction|jn|stn|rly)\b/i.test(q);
    const cityTerms = q.toLowerCase().replace(/\b(railway|rail|station|junction|jn|stn|rly)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
    const railRank = (name: string) => {
      if (!rail || !/railway station/i.test(name)) return 0;
      const primary = name.toLowerCase().split(",")[0].replace(/\b(railway|rail|station|junction|jn|stn|rly)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
      return primary === cityTerms ? 2 : 1;
    };
    return railRank(b.name) - railRank(a.name) || distanceKm(a.point, bias) - distanceKm(b.point, bias);
  });
}

export async function reversePlace(point: Point): Promise<Place | null> {
  const params = new URLSearchParams({ lat: String(point[0]), lon: String(point[1]) });
  const response = await fetch(`/api/geo/reverse?${params}`, { signal: AbortSignal.timeout(9000) });
  if (!response.ok) return null;
  const data = await response.json() as { features?: Feature[] };
  const p = data.features?.[0]?.properties;
  if (!p) return null;
  return { point, name: [...new Set([p.name || p.street, p.city || p.district, p.state].filter(Boolean))].join(", ") || "Your current location", city: p.city || p.district || p.state };
}

export function legPath(leg: Leg): RoadPath {
  const points: Point[] = [];
  for (const step of leg.steps ?? []) for (const [lon, lat] of step.geometry?.coordinates ?? []) {
    const last = points.at(-1);
    if (!last || last[0] !== lat || last[1] !== lon) points.push([lat, lon]);
  }
  return { points, distance: leg.distance, duration: leg.duration };
}

export async function roadLegs(points: Point[], request:typeof fetch=fetch): Promise<RoadPath[]> {
  const coordinates = points.map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(";");
  const response = await request(`/api/geo/route?${new URLSearchParams({ coordinates, steps: "true" })}`, { signal: AbortSignal.timeout(14000) });
  if (!response.ok) throw new Error("Road routing is unavailable");
  const data = await response.json() as RoadResponse;
  const route = data.routes?.[0];
  if (data.code !== "Ok" || !route || route.legs.length !== points.length - 1) throw new Error("No road route found");
  return route.legs.map(legPath);
}

export function joinRoads(legs: RoadPath[]): RoadPath {
  const points: Point[] = [];
  for (const leg of legs) for (const p of leg.points) {
    const last = points.at(-1);
    if (!last || last[0] !== p[0] || last[1] !== p[1]) points.push(p);
  }
  return { points, distance: legs.reduce((n, leg) => n + leg.distance, 0), duration: legs.reduce((n, leg) => n + leg.duration, 0) };
}

// Geometry arrays are immutable. Index once and binary-search the active road segment.
const lengthsByPath = new WeakMap<Point[],Float64Array>();
function distances(points:Point[]) {
  let lengths=lengthsByPath.get(points);
  if (!lengths) {
    lengths=new Float64Array(points.length);
    for(let i=1;i<points.length;i++) lengths[i]=lengths[i-1]+distanceKm(points[i-1],points[i]);
    lengthsByPath.set(points,lengths);
  }
  return lengths;
}

function sample(points:Point[], lengths:Float64Array, target:number):Point {
  let lo=1,hi=points.length-1;
  while (lo<hi) {
    const mid=(lo+hi)>>>1;
    if (lengths[mid]<target) lo=mid+1;
    else hi=mid;
  }
  const a=points[lo-1], b=points[lo];
  const t=(target-lengths[lo-1])/Math.max(1e-12,lengths[lo]-lengths[lo-1]);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}

export function pointAlong(points:Point[],progress:number):Point {
  if (points.length<2) return points[0]??[0,0];
  const lengths=distances(points);
  return sample(points,lengths,Math.min(1,Math.max(0,progress))*lengths[lengths.length-1]);
}

export function roadPose(points:Point[],fraction:number) {
  if (points.length<2) return {position:pointAlong(points,0),heading:0};
  const lengths=distances(points);
  const total=lengths[lengths.length-1];
  const m=Math.max(0,Math.min(1,fraction))*total;
  const position=sample(points,lengths,m);
  // A four-metre tangent softens noisy GPS vertices without cutting a corner.
  const a=sample(points,lengths,Math.max(0,m-.004));
  const b=sample(points,lengths,Math.min(total,m+.004));
  const dx=(b[1]-a[1])*Math.cos(position[0]*Math.PI/180);
  const heading=(Math.atan2(dx,b[0]-a[0])*180/Math.PI+360)%360;
  return {position,heading};
}
