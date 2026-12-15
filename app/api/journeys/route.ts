import { randomInt, randomUUID } from "node:crypto";
import { count, instrument, webMetrics } from "@/lib/telemetry";
import { demoPool, remainingPool } from "@/shared/pooling";
import { clears } from "@/shared/detour";
import { reserve, releaseOthers } from "@/lib/inventory";
import { allowed, shortlist } from "@/lib/dispatch";
import { accountFor, claimDriver, originOf } from "@/lib/identity";
import { localCheckout, openCheckout, reconcile, refund, stripeAvailable } from "@/lib/payments";
import {cityProfiles as profiles, canRequest} from "@/shared/city-fleet";
import { load, save, secret, type RecordData } from "@/lib/journey-store";
import { cityLimitKm, distanceKm, pointAlong, type Place, type Point, type RoadPath } from "@/shared/geo-client";
import { offerMs, progress, quote, bookingLegMs, legEnd, type Access, type Plan, type Snapshot } from "@/shared/journey";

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
  if (t.stage === "assigned" || t.stage === "ride") {
    const deadline = legEnd(t);
    if (now < deadline) return;
    t.since = deadline;
    if (t.stage === "assigned") {
      t.stage = "arrived";
    } else {
      t.actualEnd = deadline;
      t.stage = "checkout";
    }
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
  const { keys, pin, pending, review, riderAccount, driverAccount, stripeSession, payment, ...rest } = t;
  void [pending,riderAccount,driverAccount];
  if(access!=="owner") delete rest.comparison;
  delete rest.pendingReceipt;
  const snapshot: Snapshot = { ...rest, access, serverTime: Date.now(), warning };
  if (access === "owner") Object.assign(snapshot, { pin, review, payment, stripeAvailable, receiptPending:!!t.pendingReceipt, paymentPending:!!(stripeSession || t.pendingReceipt) && !payment, invites: { driver: keys.driver, viewer: keys.viewer } });
  return snapshot;
}

async function create(plan: Plan,request:Request) {
  const now = Date.now();
  if (!plan || !validPlace(plan.pickup) || !validPlace(plan.destination) || !Array.isArray(plan.stops) || plan.stops.length > 2 ||
    ![...plan.stops, plan.destination].every(p => validPlace(p) && distanceKm(p.point, plan.pickup.point) <= cityLimitKm) ||
    !validRoad(plan.road, plan.pickup.point, plan.destination.point)) return fail("Choose a road route within the metro service area.");
  if (!Number.isFinite(plan.departure) || plan.departure < 0 || plan.departure > now + 12*3600000) return fail("Schedule within 12 hours.");
  const requested=plan.requestedVehicle;
  if (requested!==undefined && (typeof requested!=="string" || plan.candidates?.length!==1 ||
    plan.candidates[0]?.id!==requested || !canRequest(requested))) return fail("Choose an available vehicle.");
  const radius=requested ? cityLimitKm : plan.expand===true?12:2;
  const pooled=plan.kind==="cab" && plan.pooled===true;
  const market=plan.market;
  if(market && (!Number.isInteger(market.pressure)||market.pressure<0||market.pressure>10||
    typeof market.rain!=="boolean"))return fail("Invalid neighborhood estimate.");
  if (!Array.isArray(plan.candidates) || !plan.candidates.length || plan.candidates.length > 15 ||
    !plan.candidates.every(c => c && profile(c.id)?.type === plan.kind && typeof plan.kind === "string" && validPoint(c.position) &&
      distanceKm(c.position,plan.pickup.point) <= radius && validRoad(c.approach,c.position,plan.pickup.point)) ||
    new Set(plan.candidates.map(c => c.id)).size !== plan.candidates.length) return fail("Invalid nearby vehicles.");
  const origin = plan.pickup.point;
  const verified=plan.verified===true;
  const riderAccount=verified ? await accountFor(request) : null;
  if (verified && !riderAccount) return fail("Verify your passenger wallet first.",403);
  const {source,drivers:ordered}=await shortlist(origin,plan.kind,plan.candidates,radius);
  const [candidate,...pending]=ordered;
  const manual=verified || !!plan.manual;
  if (!candidate) return fail("No available drivers within 2 km.");
  const t: RecordData = {
    requestedVehicle:requested, pickup: plan.pickup, destination: plan.destination, stops: plan.stops, road: plan.road,
    departure: Math.max(now,plan.departure), manual, kind: plan.kind, verified, riderAccount:riderAccount??undefined, dispatch:source,
    comparison:ordered,market,pooled,pool:pooled?demoPool(plan.road):undefined,
    ...quote(plan.kind, plan.road.distance, ordered.length,market,pooled),
    id: randomUUID(), keys: { owner: secret(), driver: secret(), viewer: secret() }, pin: pin(),
    revision: 1, stage: plan.departure > now ? "scheduled" : manual ? "offered" : "assigned",
    since: now, expires: now + 86400000, checkedIn: false, attempts: 0,
    candidate, pending, driver: profile(candidate.id)!.driver,
  };
  const held=[candidate.id,...(manual?pending.map(c=>c.id):[])];
  if(!await reserve(t,held)) return fail("A driver was just reserved. Refresh the selection and retry.",409);
  if (!await save(t)) {
    await reserve(t,[]);
    return fail("Please retry booking.",409);
  }
  return reply({ ...view(t,"owner"), token: t.keys.owner },201);
}

export async function GET(){
  return Response.json(await webMetrics(),{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:Request){
  return instrument(()=>handle(request));
}
async function handle(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("JSON required",415);
  if (Number(request.headers.get("content-length")) > 600000) return fail("Request too large",413);
  const raw = await request.text();
  if (raw.length > 600000) return fail("Request too large",413);
  let b;
  try { b = JSON.parse(raw); } catch { return fail("Invalid JSON"); }
  try {
    const group=b?.action==="create"?"book":b?.action==="read"?"read":"write";
    if (!await allowed(request,group)) return fail("Too many requests. Retry in a minute.",429);
    if (b?.action === "create"){
      const result=await create(b.plan,request);
      if(!result.ok)count("rejected");
      return result;
    }
    if (typeof b?.id !== "string" || !/^[a-f0-9-]{36}$/.test(b.id)) return fail("Invalid trip");
    const auth = request.headers.get("authorization");
    if (b.action==="recover") {
      const account=await accountFor(request);
      if (!account) return fail("Verify your wallet first.",403);
      const saved=(await load(b.id))?.value;
      const access=saved?.riderAccount===account?"owner":saved?.driverAccount===account?"driver":null;
      if (!saved || !access || saved.expires<=Date.now()) return fail("No active ride for this account.",403);
      advance(saved,Date.now());
      return reply({...view(saved,access),token:saved.keys[access]});
    }
    if (!auth || !/^Bearer [a-f0-9]{48}$/.test(auth)) return fail("Trip access required",403);
    const entry = await load(b.id);
    const t = entry?.value;
    const access = t && (["driver","viewer","owner"] as const).find(role => t.keys[role] === auth.slice(7));
    if (!access || !entry || !t) return fail("Invalid trip link",403);
    const now = Date.now();
    if (now >= t.expires) return fail("Trip link expired",410);
    advance(t, now);
    let driverAccount:string|null=null;
    if (t.verified && access!=="viewer") {
      const account=await accountFor(request);
      const driverAction=["accept","decline","arrive","start"].includes(b.action);
      if (access==="owner" && (account!==t.riderAccount || driverAction))
        return fail("Use the signed-in passenger account. Driver actions require a distinct wallet.",403);
      if (access==="driver") {
        if (t.driverAccount && account!==t.driverAccount) return fail("Sign in with the assigned driver wallet.",403);
        if (driverAction && (!account || account===t.riderAccount))
          return fail("Verify a different wallet for the driver.",403);
        driverAccount=account;
      }
    }
    if (b.action === "read") {
      if(["checkout","unmatched"].includes(t.stage)) await releaseOthers(t);
      return reply(view(t,access));
    }
    if (access === "viewer" || (access === "driver" && !["accept","decline","arrive","start"].includes(b.action))) return fail("Read or role access only",403);
    if ((b.action === "checkout" || (b.action==="reconcile" && t.payment?.provider==="x1-sandbox")) && t.stage === "complete") {count("duplicates");return reply(view(t,access));}
    if (b.action==="refund" && t.payment?.status==="refunded") return reply(view(t,access));
    if (b.revision !== t.revision || b.candidate !== t.candidate.id) return fail("Trip changed. Check the latest update.",409);
    const active = !["cancelled","complete","unmatched"].includes(t.stage);
    let warning: string | undefined;
    if(t.pendingReceipt && !["reconcile","read"].includes(b.action))return fail("Check the original sandbox receipt first.",409);
    if (b.action==="stripe" && t.stage==="checkout" && stripeAvailable) {
      const redirect=await openCheckout(t,originOf(request));
      if (!redirect) return fail("Check payment status before retrying.",409);
      t.revision++;
      if (!await save(t,entry.etag)) return fail("Ride changed. Check payment status.",409);
      return reply({...view(t,access),redirect});
    }
    if (b.action==="reconcile" && t.stripeSession) {
      if (!await reconcile(t)) return reply(view(t,access,"No new payment update from Stripe."));
      t.revision++;
      if (!await save(t,entry.etag)) return fail("Payment changed. Refresh the ride.",409);
      return reply(view(t,access));
    }
    if(b.action==="reconcile" && t.pendingReceipt && t.stage==="checkout"){
      t.payment=t.pendingReceipt;
      delete t.pendingReceipt;
      t.stage="complete";
      warning="Payment recovered · one sandbox charge.";
    } else if (b.action === "cancel" && active && t.stage !== "checkout") t.stage = "cancelled";
    else if (b.action === "decline" && t.stage === "offered") reassign(t,now);
    else if (b.action === "accept" && t.stage === "offered") {
      if (t.verified) {
        if (!driverAccount || !await claimDriver(driverAccount,t)) return fail("Driver already committed to another ride.",409);
        t.driverAccount=driverAccount;
      }
      t.stage="assigned";
    }
    else if (b.action === "arrive" && t.stage === "assigned") t.stage = "arrived";
    else if (b.action === "start" && t.stage === "arrived") {
      if (t.attempts >= 5) return fail("PIN locked. Cancel and rebook.",429);
      if (b.pin !== t.pin) {
        t.attempts++;
        warning = t.attempts === 5 ? "PIN locked. Cancel and rebook." : "Incorrect PIN. Check with the passenger.";
      } else {
        t.stage="ride";
        t.predictedEnd=now+bookingLegMs;
      }
    } else if (b.action === "checkin" && active) t.checkedIn = true;
    else if (b.action === "reroute" && t.stage === "ride") {
      const current = pointAlong(t.road.points,progress(t,now));
      if (!validPlace(b.destination) || distanceKm(t.pickup.point,b.destination.point)>cityLimitKm ||
        !validRoad(b.road,current,b.destination.point)) return fail("Route changed. Retry from your current position.");
      if(b.block && (!validPoint(b.block)||!clears(b.road,b.block)))return fail("The alternative crosses the closure.");
      if(t.pool)t.pool=remainingPool(t.pool,progress(t,now));
      t.closure=b.block;
      t.destination = b.destination;
      t.road = b.road;
      t.stops = [];
    } else if (b.action === "checkout" && t.stage === "checkout" && !t.stripeSession) {
      warning=localCheckout(t,b.scenario==="decline");
      if (warning) return reply(view(t,access,warning));
      if(b.scenario==="lost"){
        t.pendingReceipt=t.payment;
        delete t.payment;
        t.stage="checkout";
        warning="Confirmation interrupted. Recover the existing receipt before continuing.";
      }
    } else if (b.action==="refund" && t.stage==="complete" && t.payment) {
      await refund(t);
    }
    else if (b.action === "rate" && t.stage === "complete" && Number.isInteger(b.rating) && b.rating >= 1 && b.rating <= 5 && typeof b.review === "string" && b.review.length <= 500) {
      t.rating = b.rating;
      t.review = b.review;
    } else return fail("Action unavailable at this stage",409);
    if (!warning && !["checkin","rate","refund"].includes(b.action)) t.since = now;
    t.revision++;
    if (!await save(t,entry.etag)) return fail("Trip changed. Retry the action.",409);
    if(["accept","decline","checkout","cancel"].includes(b.action) || (b.action==="start" && t.stage==="ride")){
      // The ride is already committed. A delayed inventory cleanup must
      // not turn a successful action into an apparent booking failure.
      await releaseOthers(t).catch(()=>console.warn("Inventory cleanup deferred"));
    }
    return reply(view(t,access,warning));
  } catch (error) {
    console.error("journey service failure",error instanceof Error && error.constructor.name);
    return fail("Trip service unavailable. Please retry.",503);
  }
}
