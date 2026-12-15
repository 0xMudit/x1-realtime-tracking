import type { Place, Point, RoadPath } from "./geo-client";

export type Kind = "cab" | "auto" | "bus" | "bike";
export type Access = "owner" | "driver" | "viewer";
export type Candidate = { id: string; position: Point; approach: RoadPath };
export type Market={pressure:number;rain:boolean};
export type Plan = {
  market?:Market; pooled?:boolean; expand?:boolean;
  pickup: Place; destination: Place; stops: Place[]; road: RoadPath;
  kind: Kind; requestedVehicle?: string; candidates: Candidate[]; manual: boolean; departure: number; verified?: boolean;
};
export type Phase = "scheduled" | "offered" | "assigned" | "arrived" | "ride" | "checkout" | "complete" | "cancelled" | "unmatched";
export type Journey = Omit<Plan, "candidates"> & {
  id: string; revision: number; stage: Phase; since: number; expires: number;
  driver: string; candidate: Candidate; fare: number; factor: number;
  comparison?:Candidate[];
  closure?:Point; pendingReceipt?:Journey["payment"];
  predictedEnd?:number; actualEnd?:number;
  dispatch?: "redis" | "local";
  payment?: {provider:"stripe-test"|"x1-sandbox"; status:"paid"|"refunded"|"refund-pending"; reference:string; amount:number; updated:number};
  checkedIn: boolean; rating?: number; review?: string; attempts: number;
};
export type Snapshot = Journey & {
  access: Access; pin?: string; invites?: { driver: string; viewer: string };
  serverTime: number; warning?: string; stripeAvailable?: boolean; receiptPending?:boolean; paymentPending?: boolean;
};
export const labels: Record<Phase,string> = {
  scheduled: "Scheduled pickup", offered: "Waiting for a driver", assigned: "Driver on the way",
  arrived: "Driver at pickup", ride: "On the road", checkout: "Destination reached",
  complete: "Ride complete", cancelled: "Ride cancelled", unmatched: "No drivers left nearby",
};
const rates = { cab: [67,18], auto: [38,13], bike: [26,9], bus: [23,7] };
export function quote(kind: Kind, distance: number, supply: number,market?:Market,pooled=false) {
  const [base, perKm] = rates[kind];
  const factor = (1 + Math.max(0, 4 - supply) * 0.05 + (market?.pressure??0)*.05 +
    (market?.rain ? .1 : 0))*(kind==="cab" && pooled ? .8 : 1);
  return { factor, fare: Math.round((base + perKm * distance / 1000) * factor / 5) * 5 };
}
export const offerMs = 60000;
// Only the two moving legs of a user booking are accelerated. Keep the
// provider's duration intact for dispatch, road estimates and receipt replay.
export const bookingSpeed = 4;
export function travelMs(road: RoadPath) {
  return Math.max(1,Math.round(road.duration*1000));
}
export const cabLegMs = 30_000;
export function bookedTravelMs(kind: Kind, road: RoadPath) {
  if (kind === "cab") return cabLegMs;
  return Math.max(1, Math.round(road.duration * 1000 / bookingSpeed));
}
type MovingTrip = Pick<Journey, "kind" | "stage" | "since" | "candidate" | "road" | "predictedEnd">;

export function legEnd(trip: MovingTrip) {
  // Rerouting replaces the geometry and resets since. Keep the cab's original deadline.
  if (trip.kind === "cab" && trip.stage === "ride" && trip.predictedEnd !== undefined) {
    return trip.predictedEnd;
  }
  const road = trip.stage === "assigned" ? trip.candidate.approach : trip.road;
  return trip.since + bookedTravelMs(trip.kind, road);
}

export function progress(trip: MovingTrip, now: number) {
  const duration = Math.max(1, legEnd(trip) - trip.since);
  return Math.min(1, Math.max(0, (now - trip.since) / duration));
}
