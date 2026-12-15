import {recordJourney} from "./stream-bridge";
import {count} from "./telemetry";
import { BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { setTimeout as delay } from "node:timers/promises";
import { randomBytes } from "node:crypto";
import type { Access, Candidate, Journey } from "@/shared/journey";


export type RecordData = Journey & {
  keys: Record<Access, string>; pin: string; pending: Candidate[]; riderAccount?: string; driverAccount?: string; stripeSession?: string;
};
type Stored = {id:string;expires:number};
type Entry<T extends Stored> = { value: T; etag: string };
// Next can load each route in a different module graph during local tests.
const local=globalThis as typeof globalThis & {x1Records?:Map<string,Entry<Stored>>};
const memory = local.x1Records ??= new Map<string, Entry<Stored>>();

export const secret = () => randomBytes(24).toString("hex");
const hosted = Boolean(process.env.BLOB_READ_WRITE_TOKEN);
export async function readRecord<T extends Stored>(bucket: string, id: string): Promise<Entry<T> | null> {
  const key = bucket+"/"+id+".json";
  if (!hosted) {
    if (process.env.VERCEL) throw Error("Missing private store");
    return structuredClone(memory.get(key) ?? null) as Entry<T> | null;
  }
  for (let attempt=0; ; attempt++) {
    try {
      const data = await get(key, { access: "private", useCache: false });
      if (!data || data.statusCode !== 200) return null;
      return { value: await new Response(data.stream).json(), etag: data.blob.etag };
    } catch (error) {
      console.warn("journey read",attempt,error instanceof Error && error.constructor.name);
      if (attempt>=2) throw error;
      await delay(200*(attempt+1));
    }
  }
}

export async function writeRecord<T extends Stored>(bucket: string, value: T, etag?: string) {
  const key = bucket+"/"+value.id+".json";
  if (!hosted) {
    if (process.env.VERCEL) throw Error("Missing private store");
    if (memory.get(key)?.etag !== etag) return false;
    for (const [key, entry] of memory) if (entry.value.expires < Date.now()) memory.delete(key);
    memory.set(key, { value: structuredClone(value), etag: secret() });
    return true;
  }
  const body = JSON.stringify(value);
  // A compressed JSON response can carry a weak HTTP validator. Only use
  // the store's strong validator if it still identifies the object we read.
  let ifMatch = etag;
  if (etag?.startsWith("W/")) {
    const metadata = await head(key);
    if (metadata.etag !== etag.slice(2)) return false;
    ifMatch = metadata.etag;
  }
  for (let attempt=0; ; attempt++) {
    try {
      await put(key, body, {
        access: "private", addRandomSuffix: false, allowOverwrite: !!etag,
        ifMatch, contentType: "application/json", ttlDays: 1,
      });
      return true;
    } catch (error) {
      console.warn("journey write",attempt,error instanceof Error && error.constructor.name);
      // A lost acknowledgement can follow a successful write. Never replay the
      // action or overwrite a competing revision when recovering from it.
      const existing = await readRecord<T>(bucket,value.id);
      if (error instanceof BlobPreconditionFailedError) return false;
      if (existing && JSON.stringify(existing.value) === body) return true;
      if (existing?.etag !== etag) return false;
      if (attempt>=2) throw error;
      await delay(250*(attempt+1));
    }
  }
}
export const load = (id:string) => readRecord<RecordData>("journeys",id);
export async function save(value:RecordData,etag?:string){
  const ok=await writeRecord("journeys",value,etag);
  if(ok){count("writes");recordJourney(value);}
  return ok;
}
