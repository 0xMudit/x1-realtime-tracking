import cachedRoutes from "@/components/delhi-fleet-routes.json";
import profiles from "@/components/fleet-profiles.json";
import { distanceKm, joinRoads, offset, pointAlong, roadLegs, type Point, type RoadPath } from "@/shared/geo-client";

export type VehicleKind = "cab" | "auto" | "bus" | "bike";
export type FleetVehicle = { id: string; type: VehicleKind; driver: string; position: Point; speedKmh: number };
type PlannedVehicle = FleetVehicle & { end: Point };
export type RoutedVehicle = PlannedVehicle & { road: RoadPath };

function planFleet(center: Point): PlannedVehicle[] {
  const closeIds = ["CAB-01", "AUTO-01", "BIKE-01", "CAB-02", "BUS-01", "BIKE-02", "CAB-03", "AUTO-02"];
  let outer = 0;
  return profiles.map((p) => {
    const closeIndex = closeIds.indexOf(p.id);
    const index = closeIndex >= 0 ? closeIndex : outer++;
    const bearing = closeIndex >= 0 ? index * 2 * Math.PI / closeIds.length : index * Math.PI * (3 - Math.sqrt(5)) + 0.3;
    const radius = closeIndex >= 0 ? 0.5 + index * 0.14 : 2.7 + 16.2 * Math.sqrt((index + 0.5) / (profiles.length - closeIds.length));
    const position = offset(center, radius, bearing);
    const end = offset(position, 0.4 + (index % 4) * 0.12, bearing + (closeIndex >= 0 ? 2.15 : Math.PI / 2));
    return { id: p.id, type: p.type as VehicleKind, driver: p.driver, speedKmh: p.nominalSpeedKmh, position, end };
  });
}

export function cachedFleet(center: Point): RoutedVehicle[] {
  const routes = cachedRoutes as unknown as Record<string, { coordinates: Point[]; distanceMeters: number; durationSeconds: number }>;
  return profiles.flatMap((profile) => {
    const route = routes[profile.id];
    if (!route || route.coordinates.length < 2) return [];
    const points: Point[] = route.coordinates.map(([lon, lat]) => [lat, lon]);
    if (!points.every((point) => distanceKm(center, point) <= 20)) return [];
    return [{ id: profile.id, type: profile.type as VehicleKind, driver: profile.driver,
      speedKmh: profile.nominalSpeedKmh, position: points[0], end: points[points.length - 1],
      road: { points, distance: route.distanceMeters, duration: route.durationSeconds } }];
  });
}
// Each pair is routed on roads. Connector legs between pairs are discarded.
export async function routeDemoFleet(center: Point, onBatch: (vehicles: RoutedVehicle[]) => void, cancelled: () => boolean) {
  const planned = planFleet(center);
  const batches: PlannedVehicle[][] = [];
  for (let i = 0; i < planned.length; i += 4) batches.push(planned.slice(i, i + 4));
  let next = 0, routed = 0;
  function accept(v: PlannedVehicle, road: RoadPath): RoutedVehicle[] {
    const limit = ["CAB-01", "CAB-02", "CAB-03", "AUTO-01", "AUTO-02", "BIKE-01", "BIKE-02", "BUS-01"].includes(v.id) ? 2 : 20;
    if (road.points.length < 2 || !road.points.every((p) => distanceKm(center, p) <= limit)) return [];
    return [{ ...v, position: road.points[0], road }];
  }
  async function worker() {
    while (!cancelled()) {
      const batch = batches[next++];
      if (!batch) return;
      let failed = batch;
      try {
        const legs = await roadLegs(batch.flatMap((v) => [v.position, v.end]));
        const valid = batch.flatMap((v, i) => accept(v, joinRoads([legs[i * 2]])));
        failed = batch.filter((v) => !valid.some((r) => r.id === v.id));
        if (!cancelled()) { routed += valid.length; onBatch(valid); }
      } catch { /* Recover each pair independently. */ }
      for (const v of failed) {
        if (cancelled()) return;
        try {
          const [road] = await roadLegs([v.position, v.end]);
          let valid = road ? accept(v, road) : [];
          // Try nearby bearings when snapping puts a route outside its service area.
          for (let attempt = 1; !valid.length && attempt <= 2 && !cancelled(); attempt++) {
            const angle = Math.atan2((v.position[1] - center[1]) * Math.cos(center[0] * Math.PI / 180), v.position[0] - center[0]) + attempt * 2.1;
            const radius = distanceKm(center, v.position) * 0.85;
            const start = offset(center, radius, angle);
            const end = offset(start, 0.35, angle + 2.15);
            const [alternate] = await roadLegs([start, end]);
            if (alternate) valid = accept({ ...v, position: start, end }, alternate);
          }
          if (!cancelled()) { routed += valid.length; if (valid.length) onBatch(valid); }
        } catch { /* Vehicles without a road route remain unavailable. */ }
      }
    }
  }
  await Promise.all([worker(), worker()]);
  return routed;
}

export function movingFleet(vehicles: RoutedVehicle[], seconds: number): FleetVehicle[] {
  return vehicles.map(({ road, id, type, driver, speedKmh }) => {
    const duration = Math.max(30, road.distance / (speedKmh / 3.6));
    const seed = [...id].reduce((n, char) => (n * 31 + char.charCodeAt(0)) >>> 0, 7);
    const phase = (seconds / duration + (seed % 97) / 97) % 2;
    return { id, type, driver, speedKmh, position: pointAlong(road.points, phase <= 1 ? phase : 2 - phase) };
  });
}
