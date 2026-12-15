import { randomInt, randomUUID } from "node:crypto";
import profiles from "@/components/fleet-profiles.json";
import { load, save, secret, shortlist, type RecordData } from "@/lib/journey-store";
import { distanceKm, pointAlong, type Place, type Point, type RoadPath } from "@/shared/geo-client";
import { offerMs, progress, quote, travelMs, type Access, type Plan, type Snapshot } from "@/shared/journey";

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (error: string, status = 400) => reply({ error }, status);
const validPoint = (p: Point) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;
const validPlace = (p: Place) => p && typeof p.name === "string" && p.name.trim().length > 0 && p.name.length <= 300 && validPoint(p.point);
function validRoad(r: RoadPath, start: Point, finish: Point) {
  return r && Array.isArray(r.points) && r.points.length >= 2 && r.points.length <= 12000 && r.points.every(validPoint)
    && Number.isFinite(r.distance) && r.distance > 0 && r.distance < 300000 && Number.isFinite(r.duration) && r.duration > 0
    && distanceKm(r.points[0],start) < 1 && distanceKm(r.points.at(-1)!,finish) < 1;
}
const profile = (id: string) => profiles.find(p => p.id === id);
const pin = () => String(randomInt(1000,10000));
function advance(t: RecordData, now: number) {
  if (t.stage === "scheduled" && now >= t.departure) {
    t.stage = t.manual ? "offered" : "assigned";
    t.since = t.departure;
  }
  while (t.stage === "offered" && now >= t.since + offerMs) reassign(t, t.since + offerMs);
  if (t.stage === "assigned" && now >= t.since + travelMs(t.candidate.approach,true)) {
    t.since += travelMs(t.candidate.approach,true);
    t.stage = "arrived";
  }
  if (t.stage === "ride" && now >= t.since + travelMs(t.road)) {
    t.since += travelMs(t.road);
    t.stage = "checkout";
  }
}
function reassign(t: RecordData, now: number) {
  const next = t.pending.shift();
  t.since = now;
  if (!next) { t.stage = "unmatched"; return; }
  t.candidate = next;
  t.driver = profile(next.id)!.driver;
}
function view(t: RecordData, access: Access, warning?: string) {
  const { keys, pin, pending, review, ...rest } = t;
  void pending;
  const snapshot: Snapshot = { ...rest, access, serverTime: Date.now(), warning };
  if (access === "owner") Object.assign(snapshot, { pin, review, invites: { driver: keys.driver, viewer: keys.viewer } });
  return snapshot;
}

async function create(plan: Plan) {
  const now = Date.now();
  if (!plan || !validPlace(plan.pickup) || !validPlace(plan.destination) || !Array.isArray(plan.stops) || plan.stops.length > 2 ||
    ![...plan.stops, plan.destination].every(p => validPlace(p) && distanceKm(p.point, plan.pickup.point) <= 20) ||
    !validRoad(plan.road, plan.pickup.point, plan.destination.point)) return fail("Choose a road route with each stop within 20 km.");
  if (!Number.isFinite(plan.departure) || plan.departure < 0 || plan.departure > now + 12*3600000) return fail("Schedule within 12 hours.");
  if (!Array.isArray(plan.candidates) || !plan.candidates.length || plan.candidates.length > 15 ||
    !plan.candidates.every(c => c && profile(c.id)?.type === plan.kind && typeof plan.kind === "string" && validPoint(c.position) &&
      distanceKm(c.position,plan.pickup.point) <= 2 && validRoad(c.approach,c.position,plan.pickup.point)) ||
    new Set(plan.candidates.map(c => c.id)).size !== plan.candidates.length) return fail("Invalid nearby vehicles.");
  const origin = plan.pickup.point;
  const ordered = plan.candidates.sort((a,b) => distanceKm(origin,a.position) - distanceKm(origin,b.position));
  const [candidate,...pending] = await shortlist(origin,ordered);
  if (!candidate) return fail("No available drivers within 2 km.");
  const t: RecordData = {
    pickup: plan.pickup, destination: plan.destination, stops: plan.stops, road: plan.road,
    departure: Math.max(now,plan.departure), manual: !!plan.manual, kind: plan.kind,
    ...quote(plan.kind, plan.road.distance, ordered.length),
    id: randomUUID(), keys: { owner: secret(), driver: secret(), viewer: secret() }, pin: pin(),
    revision: 1, stage: plan.departure > now ? "scheduled" : plan.manual ? "offered" : "assigned",
    since: now, expires: now + 86400000, checkedIn: false, attempts: 0,
    candidate, pending, driver: profile(candidate.id)!.driver,
  };
  if (!await save(t)) return fail("Please retry booking.",409);
  return reply({ ...view(t,"owner"), token: t.keys.owner },201);
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("JSON required",415);
  if (Number(request.headers.get("content-length")) > 600000) return fail("Request too large",413);
  const raw = await request.text();
  if (raw.length > 600000) return fail("Request too large",413);
  let b;
  try { b = JSON.parse(raw); } catch { return fail("Invalid JSON"); }
  try {
    if (b?.action === "create") return await create(b.plan);
    if (typeof b?.id !== "string" || !/^[a-f0-9-]{36}$/.test(b.id)) return fail("Invalid trip");
    const auth = request.headers.get("authorization");
    if (!auth || !/^Bearer [a-f0-9]{48}$/.test(auth)) return fail("Trip access required",403);
    const entry = await load(b.id);
    const t = entry?.value;
    const access = t && (["driver","viewer","owner"] as const).find(role => t.keys[role] === auth.slice(7));
    if (!access || !entry || !t) return fail("Invalid trip link",403);
    const now = Date.now();
    if (now >= t.expires) return fail("Trip link expired",410);
    advance(t, now);
    if (b.action === "read") return reply(view(t,access));
    if (access === "viewer" || (access === "driver" && !["accept","decline","arrive","start"].includes(b.action))) return fail("Read or role access only",403);
    if (b.action === "checkout" && t.stage === "complete") return reply(view(t,access));
    if (b.revision !== t.revision || b.candidate !== t.candidate.id) return fail("Trip changed. Check the latest update.",409);
    const active = !["cancelled","complete","unmatched"].includes(t.stage);
    let warning: string | undefined;
    if (b.action === "cancel" && active && t.stage !== "checkout") t.stage = "cancelled";
    else if (b.action === "decline" && t.stage === "offered") reassign(t,now);
    else if (b.action === "accept" && t.stage === "offered") t.stage = "assigned";
    else if (b.action === "arrive" && t.stage === "assigned") t.stage = "arrived";
    else if (b.action === "start" && t.stage === "arrived") {
      if (t.attempts >= 5) return fail("PIN locked. Cancel and rebook.",429);
      if (b.pin !== t.pin) {
        t.attempts++;
        warning = t.attempts === 5 ? "PIN locked. Cancel and rebook." : "Incorrect PIN. Check with the passenger.";
      } else t.stage = "ride";
    } else if (b.action === "checkin" && active) t.checkedIn = true;
    else if (b.action === "reroute" && t.stage === "ride") {
      const current = pointAlong(t.road.points,progress(t,now));
      if (!validPlace(b.destination) || distanceKm(t.pickup.point,b.destination.point)>20 ||
        !validRoad(b.road,current,b.destination.point)) return fail("Route changed. Retry from your current position.");
      t.destination = b.destination;
      t.road = b.road;
      t.stops = [];
    } else if (b.action === "checkout" && t.stage === "checkout") t.stage = "complete";
    else if (b.action === "rate" && t.stage === "complete" && Number.isInteger(b.rating) && b.rating >= 1 && b.rating <= 5 && typeof b.review === "string" && b.review.length <= 500) {
      t.rating = b.rating;
      t.review = b.review;
    } else return fail("Action unavailable at this stage",409);
    if (!warning && !["checkin","rate"].includes(b.action)) t.since = now;
    t.revision++;
    if (!await save(t,entry.etag)) return fail("Trip changed. Retry the action.",409);
    return reply(view(t,access,warning));
  } catch (error) {
    console.error("journey service failure",error instanceof Error && error.constructor.name);
    return fail("Trip service unavailable. Please retry.",503);
  }
}
