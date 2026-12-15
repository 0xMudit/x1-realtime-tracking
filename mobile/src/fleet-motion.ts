import profiles from "../../components/fleet-profiles.json";
import { nearIds } from "../../shared/city-fleet";
import { offset, roadPose, legPath, type Point, type RoadPath } from "../../shared/geo-client";
import { progress, type Kind, type Snapshot } from "../../shared/journey";
import { webOrigin } from "./web-origin";

export type FleetPlan = {
  id: string; type: Kind; driver: string; speedKmh: number; position: Point;
  heading: number; road: Point[]; distance: number; phase: number; available: boolean;
};

export function tripPose(trip: Snapshot, serverTime: number) {
  const { stage } = trip;
  const path = stage === "ride" || stage === "checkout" ? trip.road : trip.candidate.approach;
  const fraction = stage === "offered" ? 0 : stage === "arrived" || stage === "checkout" ? 1 : progress(trip, serverTime);
  const { position: [latitude, longitude], heading } = roadPose(path.points, fraction);
  return { coordinate: { latitude, longitude }, heading, fraction };
}

export async function roads(points: Point[], parent?: AbortSignal): Promise<RoadPath[]> {
  const coordinates = points.map(([lat, lon]) => lon.toFixed(6) + "," + lat.toFixed(6)).join(";");
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (parent?.aborted) throw Error("Request cancelled");
  parent?.addEventListener("abort", abort);
  const timer = setTimeout(abort, 15000);
  try {
    const response = await fetch(webOrigin + "/api/geo/route?" + new URLSearchParams({coordinates, steps:"true"}), {signal:controller.signal});
    if (!response.ok) throw Error("Road routing unavailable. Try again.");
    const {routes} = await response.json();
    const legs: Parameters<typeof legPath>[0][] = routes?.[0]?.legs;
    if (legs?.length !== points.length - 1) throw Error("No driving route found.");
    return legs.map(legPath);
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener("abort", abort);
  }
}

export function planFleet(center: Point): FleetPlan[] {
  let outer = 0;
  return profiles.map(({id, type, driver, nominalSpeedKmh}) => {
    const inner = nearIds.indexOf(id);
    const index = inner >= 0 ? inner : outer++;
    const angle = inner >= 0 ? index * 2 * Math.PI / nearIds.length : index * 2.39996;
    const radius = inner >= 0 ? 0.45 + index * .14 : 2.6 + 10.5 * Math.sqrt((index + .5)/(profiles.length - nearIds.length));
    return {id, type: type as Kind, driver, speedKmh:nominalSpeedKmh, available:true,
      position:offset(center,radius,angle), road:[], distance:0, phase:0, heading:0};
  }).sort((a,b) => Number(nearIds.includes(b.id))-Number(nearIds.includes(a.id)));
}

export async function routeFleet(plans: FleetPlan[], signal: AbortSignal, publish: (batch: FleetPlan[]) => void) {
  let cursor = 0;
  async function worker() {
    while (!signal.aborted && cursor < plans.length) {
      const start = cursor;
      cursor += 4;
      const group = plans.slice(start,start+4);
      const points = group.flatMap(({position},i) => [position, offset(position, start < nearIds.length ? .36 : .9, (start+i)*2.4+2)]);
      try {
        const paths = await roads(points,signal);
        if (!signal.aborted) publish(group.map((car,i) => ({
          ...car, road:paths[2*i].points, distance:paths[2*i].distance,
        })));
      } catch { /* Keep the planned positions until the next routing attempt. */ }
    }
  }
  await Promise.all([worker(), worker()]);
}

export function moveFleet(plans: FleetPlan[], seconds: number) {
  return plans.map(car => {
    if (car.road.length < 2 || !car.distance) return car;
    const cycle = (seconds * car.speedKmh / (3.6 * car.distance)) % 2;
    const pose = roadPose(car.road,cycle < 1 ? cycle : 2-cycle);
    return {...car, phase:cycle, position:pose.position, heading:(pose.heading+(cycle < 1 ? 0 : 180))%360};
  });
}
