import { createHash, randomUUID } from "node:crypto";
import { distanceKm, type Point } from "@/shared/geo-client";
import type { Candidate, Kind } from "@/shared/journey";

type Command = (string | number)[];
const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasRedis = Boolean(url && token);

export async function transaction(commands: Command[]) {
  const res = await fetch(url + "/multi-exec", {
    method:"POST", headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    body:JSON.stringify(commands), signal:AbortSignal.timeout(3000), cache:"no-store",
  });
  if (!res.ok) throw Error("Redis unavailable");
  const rows: {result:unknown;error?:string}[] = await res.json();
  if (!Array.isArray(rows) || rows.length!==commands.length || rows.some(r=>r.error)) throw Error("Redis transaction failed");
  return rows.map(r=>r.result);
}

export async function shortlist(origin: Point, kind: Kind, candidates: Candidate[], radius=2) {
  const eligible = candidates.filter(c=>c.id.startsWith(kind.toUpperCase()+"-") && distanceKm(origin,c.position)<=radius);
  // Radius limits eligibility. Rank eligible drivers by the routed pickup time.
  const byPickupTime=(a:Candidate,b:Candidate)=>
    a.approach.duration-b.approach.duration || a.approach.distance-b.approach.distance || a.id.localeCompare(b.id);
  const local = () => ({source:"local" as const, drivers:eligible.sort(byPickupTime)});
  if (!hasRedis || !eligible.length || Math.abs(origin[0])>85) return local();
  const key = "x1:dispatch:"+kind+":"+randomUUID();
  try {
    const [,expiry,ids,ttl] = await transaction([
      ["GEOADD",key,...eligible.flatMap(c=>[c.position[1],c.position[0],c.id])],
      ["EXPIRE",key,60],
      ["GEOSEARCH",key,"FROMLONLAT",origin[1],origin[0],"BYRADIUS",radius,"KM","ASC"],
      ["TTL",key],
    ]);
    if (expiry!==1 || Number(ttl)<1 || Number(ttl)>60 || !Array.isArray(ids)) throw Error("Invalid GEO response");
    const drivers = ids.flatMap(id=>eligible.filter(c=>c.id===id));
    // Redis and the app use slightly different Earth radii at the boundary.
    if (drivers.length !== eligible.length || new Set(ids).size!==eligible.length) return local();
    return {source:"redis" as const,drivers:drivers.sort(byPickupTime)};
  } catch {
    console.warn("GEO lookup failed, using the validated local shortlist");
    return local();
  }
}

const counters = new Map<string,number>();
let windowId=0;
export async function allowed(req: Request, group: "book"|"auth"|"write"|"read") {
  const now = Math.floor(Date.now()/60000);
  const addr = process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip") || "unknown" : "localhost";
  const key = "x1:limit:"+group+":"+now+":"+createHash("sha256").update(addr).digest("hex").slice(0,20);
  const max = {book:20,auth:24,write:100,read:600}[group];
  if (hasRedis) {
    try {
      const [count] = await transaction([["INCR",key],["EXPIRE",key,120]]);
      return Number(count)<=max;
    } catch { /* Keep a local budget during Redis outages. */ }
  }
  if (now!==windowId) { counters.clear(); windowId=now; }
  const count=(counters.get(key)??0)+1;
  counters.set(key,count);
  return count<=max;
}
