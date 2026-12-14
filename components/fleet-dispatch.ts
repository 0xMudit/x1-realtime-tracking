import profiles from "./fleet-profiles.json";

export type Coordinate = [number, number]; // longitude, latitude
export type DynamicRoute = {
  origin: Coordinate;
  destination: Coordinate;
  distanceMeters: number;
  durationSeconds: number;
  coordinates: Coordinate[];
  source: string;
};
export type FleetDispatch = {
  routes: Record<string, DynamicRoute>;
  assignedIds: string[];
  pickup: Coordinate;
  destination: Coordinate;
  center: Coordinate;
  mode: "road-network" | "synthetic-fallback";
};

const vehicleProfiles = profiles as { id: string; type: string }[];
const assignedIds = ["CAB-01", "CAB-02", "CAB-03", "AUTO-01", "AUTO-02", "BIKE-01", "BUS-01"];
const radiusMeters = 15_000;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));

function offset(point: Coordinate, distanceMeters: number, bearing: number): Coordinate {
  const earthRadius = 6_371_000;
  const angular = distanceMeters / earthRadius;
  const lat1 = point[1] * Math.PI / 180;
  const lon1 = point[0] * Math.PI / 180;
  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing));
  const lon2 = lon1 + Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1), Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2));
  return [((lon2 * 180 / Math.PI + 540) % 360) - 180, lat2 * 180 / Math.PI];
}

function distance(a: Coordinate, b: Coordinate) {
  const radians = Math.PI / 180;
  const lat1 = a[1] * radians, lat2 = b[1] * radians;
  const dLat = lat2 - lat1, dLon = (b[0] - a[0]) * radians;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

function makeFallback(a: Coordinate, b: Coordinate): Coordinate[] {
  const mid = offset(a, Math.min(distance(a, b) * 0.12, 1200), Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2);
  return Array.from({ length: 17 }, (_, index) => {
    const t = index / 16;
    return [a[0] * (1 - t) ** 2 + 2 * mid[0] * (1 - t) * t + b[0] * t ** 2, a[1] * (1 - t) ** 2 + 2 * mid[1] * (1 - t) * t + b[1] * t ** 2];
  });
}

function routeStops(center: Coordinate, pickup: Coordinate, destination: Coordinate, includeAssignments: boolean) {
  const stops: Coordinate[] = [];
  const segments = new Map<string, { from: number; to: number }>();
  let priorityIndex = 0;
  for (let index = 0; index < vehicleProfiles.length; index++) {
    const profile = vehicleProfiles[index];
    const assigned = includeAssignments && assignedIds.includes(profile.id);
    if (assigned) {
      const angle = priorityIndex++ * (2 * Math.PI / assignedIds.length);
      const start = offset(pickup, 1250, angle);
      // The single road tour links the previous vehicle's endpoint to this start;
      // that connector leg is discarded when extracting per-vehicle route legs.
      const routeStart = stops.length;
      stops.push(start, pickup, destination);
      segments.set(profile.id, { from: routeStart, to: routeStart + 2 });
    } else {
      const fleetIndex = index + 1;
      const fraction = (fleetIndex - 0.5) / (vehicleProfiles.length + 1);
      const bearing = fleetIndex * goldenAngle;
      const start = offset(center, Math.min(14_000, radiusMeters * Math.sqrt(fraction)), bearing);
      const endpointDistance = 900 + (fleetIndex % 5) * 240;
      let end = offset(start, endpointDistance, bearing + Math.PI / 2 + (fleetIndex % 3) * 0.4);
      if (distance(center, end) > radiusMeters) end = offset(start, endpointDistance, bearing + Math.PI);
      const routeStart = stops.length;
      stops.push(start, end);
      segments.set(profile.id, { from: routeStart, to: routeStart + 1 });
    }
  }
  return { stops, segments };
}

type OsrmResponse = {
  code: string;
  routes?: { legs: { distance: number; duration: number; steps?: { geometry?: { coordinates?: Coordinate[] } }[] }[] }[];
};

function mergeLegs(legs: NonNullable<OsrmResponse["routes"]>[number]["legs"], from: number, to: number) {
  const coordinates: Coordinate[] = [];
  let distanceMeters = 0;
  let durationSeconds = 0;
  for (let legIndex = from; legIndex < to; legIndex++) {
    const leg = legs[legIndex];
    if (!leg) continue;
    distanceMeters += leg.distance;
    durationSeconds += leg.duration;
    for (const step of leg.steps ?? []) {
      for (const coordinate of step.geometry?.coordinates ?? []) {
        const last = coordinates.at(-1);
        if (!last || last[0] !== coordinate[0] || last[1] !== coordinate[1]) coordinates.push(coordinate);
      }
    }
  }
  return { coordinates, distanceMeters, durationSeconds };
}

export async function buildFleetDispatch(center: Coordinate, pickup: Coordinate, destination: Coordinate, includeAssignments = true): Promise<FleetDispatch> {
  const cacheKey = `x1-fleet-route-v1:${includeAssignments ? 1 : 0}:${[...center, ...pickup, ...destination].map((n) => n.toFixed(4)).join(":")}`;
  let cached: string | null = null;
  try { cached = sessionStorage.getItem(cacheKey); } catch { /* Private browsing may disable session storage. */ }
  const { stops, segments } = routeStops(center, pickup, destination, includeAssignments);
  let response: OsrmResponse | undefined;
  if (cached) {
    try { response = JSON.parse(cached) as OsrmResponse; } catch { sessionStorage.removeItem(cacheKey); }
  }
  if (!response) {
    const waypoints = stops.map(([lon, lat]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${waypoints}?steps=true&overview=false&geometries=geojson&alternatives=false&continue_straight=false`;
    const result = await fetch(url, { signal: AbortSignal.timeout(18_000) });
    if (!result.ok) throw new Error(`Routing service returned ${result.status}`);
    response = await result.json() as OsrmResponse;
    if (response.code !== "Ok" || !response.routes?.[0]?.legs?.length) throw new Error(`Routing service: ${response.code || "no route"}`);
    try { sessionStorage.setItem(cacheKey, JSON.stringify(response)); } catch { /* Cache is an optimization only. */ }
  }

  const legs = response.routes?.[0]?.legs;
  if (!legs) throw new Error("Cached road route is incomplete");
  const routes: Record<string, DynamicRoute> = {};
  for (const profile of vehicleProfiles) {
    const segment = segments.get(profile.id)!;
    const route = mergeLegs(legs, segment.from, segment.to);
    const origin = route.coordinates[0] ?? stops[segment.from];
    const destinationPoint = route.coordinates.at(-1) ?? stops[segment.to];
    routes[profile.id] = {
      origin,
      destination: destinationPoint,
      distanceMeters: route.distanceMeters || distance(origin, destinationPoint),
      durationSeconds: route.durationSeconds,
      coordinates: route.coordinates.length >= 2 ? route.coordinates : makeFallback(origin, destinationPoint),
      source: "OSRM · one batched OpenStreetMap route request",
    };
  }
  return { routes, assignedIds: includeAssignments ? assignedIds : [], pickup, destination, center, mode: "road-network" };
}

export function makeSyntheticDispatch(center: Coordinate, pickup: Coordinate, destination: Coordinate, includeAssignments = true): FleetDispatch {
  const { stops, segments } = routeStops(center, pickup, destination, includeAssignments);
  const routes: Record<string, DynamicRoute> = {};
  for (const profile of vehicleProfiles) {
    const segment = segments.get(profile.id)!;
    const pathPoints = stops.slice(segment.from, segment.to + 1);
    const origin = pathPoints[0], destinationPoint = pathPoints.at(-1)!;
    const coordinates: Coordinate[] = [];
    let distanceMeters = 0;
    for (let index = 0; index < pathPoints.length - 1; index++) {
      const leg = makeFallback(pathPoints[index], pathPoints[index + 1]);
      coordinates.push(...(index ? leg.slice(1) : leg));
      distanceMeters += distance(pathPoints[index], pathPoints[index + 1]);
    }
    routes[profile.id] = { origin, destination: destinationPoint, distanceMeters, durationSeconds: distanceMeters / 8, coordinates, source: "Synthetic local route · routing service unavailable" };
  }
  return { routes, assignedIds: includeAssignments ? assignedIds : [], pickup, destination, center, mode: "synthetic-fallback" };
}
