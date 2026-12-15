import { BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { setTimeout as delay } from "node:timers/promises";
import { randomBytes } from "node:crypto";
import type { Access, Candidate, Journey } from "@/shared/journey";
import type { Point } from "@/shared/geo-client";

export type RecordData = Journey & {
  keys: Record<Access, string>; pin: string; pending: Candidate[];
};
type Entry = { value: RecordData; etag: string };
const memory = new Map<string, Entry>();
const path = (id: string) => "journeys/" + id + ".json";
export const secret = () => randomBytes(24).toString("hex");
const hosted = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export async function load(id: string): Promise<Entry | null> {
  if (!hosted) {
    if (process.env.VERCEL) throw Error("Missing private store");
    return structuredClone(memory.get(id) ?? null);
  }
  for (let attempt=0; ; attempt++) {
    try {
      const data = await get(path(id), { access: "private", useCache: false });
      if (!data || data.statusCode !== 200) return null;
      return { value: await new Response(data.stream).json(), etag: data.blob.etag };
    } catch (error) {
      console.warn("journey read",attempt,error instanceof Error && error.constructor.name);
      if (attempt>=2) throw error;
      await delay(200*(attempt+1));
    }
  }
}

export async function save(value: RecordData, etag?: string) {
  if (!hosted) {
    if (process.env.VERCEL) throw Error("Missing private store");
    if (memory.get(value.id)?.etag !== etag) return false;
    for (const [key, entry] of memory) if (entry.value.expires < Date.now()) memory.delete(key);
    memory.set(value.id, { value: structuredClone(value), etag: secret() });
    return true;
  }
  const body = JSON.stringify(value);
  // A compressed JSON response can carry a weak HTTP validator. Only use
  // the store's strong validator if it still identifies the object we read.
  let ifMatch = etag;
  if (etag?.startsWith("W/")) {
    const metadata = await head(path(value.id));
    if (metadata.etag !== etag.slice(2)) return false;
    ifMatch = metadata.etag;
  }
  for (let attempt=0; ; attempt++) {
    try {
      await put(path(value.id), body, {
        access: "private", addRandomSuffix: false, allowOverwrite: !!etag,
        ifMatch, contentType: "application/json", ttlDays: 1,
      });
      return true;
    } catch (error) {
      console.warn("journey write",attempt,error instanceof Error && error.constructor.name);
      // A lost acknowledgement can follow a successful write. Never replay the
      // action or overwrite a competing revision when recovering from it.
      const existing = await load(value.id);
      if (existing && JSON.stringify(existing.value) === body) return true;
      if (existing?.etag !== etag || error instanceof BlobPreconditionFailedError) return false;
      if (attempt>=2) throw error;
      await delay(250*(attempt+1));
    }
  }
}

// This index is scoped to one synthetic fleet snapshot. Each visitor has a separate fleet.
export async function shortlist(origin: Point, candidates: Candidate[]) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || Math.abs(origin[0]) > 85) return candidates;
  const key = "x1:dispatch:" + secret();
  const response = await fetch(url + "/multi-exec", {
    method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify([
      ["GEOADD",key,...candidates.flatMap(c => [c.position[1],c.position[0],c.id])],
      ["EXPIRE",key,60],
      ["GEOSEARCH",key,"FROMLONLAT",origin[1],origin[0],"BYRADIUS",2,"KM","ASC"],
    ]), signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) throw Error("Spatial index unavailable");
  const rows = await response.json();
  if (!Array.isArray(rows[2]?.result) || rows.some((r: {error?: string}) => r.error)) throw Error("Invalid index response");
  return (rows[2].result as string[]).map(id => candidates.find(c => c.id === id)).filter(Boolean) as Candidate[];
}
