import { createHash, randomUUID } from "node:crypto";
import { getAddress, verifyMessage } from "ethers";
import { load, readRecord, secret, writeRecord, type RecordData } from "./journey-store";

type Challenge = {
  id:string; expires:number; origin:string; address:string; message:string; proof?:string;
};
const hash = (input:string)=>createHash("sha256").update(input).digest("hex");
export function originOf(request:Request) {
  return new URL(request.url).origin;
}
export async function challenge(origin:string,address:string,chainId:number) {
  const account = getAddress(address);
  if (!Number.isSafeInteger(chainId) || chainId < 1) throw Error("Invalid chain");
  const id = randomUUID();
  const expires = Date.now()+300000;
  const message = [
    new URL(origin).host+" wants you to sign in with your Ethereum account:",account,"",
    "Sign in to the X1 ride simulator. No payment or transaction is requested.","",
    "URI: "+origin+"/demo","Version: 1","Chain ID: "+chainId,"Nonce: "+secret(),
    "Issued At: "+new Date().toISOString(),"Expiration Time: "+new Date(expires).toISOString(),
  ].join("\n");
  if (!await writeRecord<Challenge>("auth",{id,expires,address:account,origin,message})) throw Error("Retry");
  return {id,message};
}

export async function signIn(origin:string,id:string,signature:string) {
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^0x[0-9a-f]{130}$/i.test(signature)) return null;
  const entry = await readRecord<Challenge>("auth",id);
  if (!entry || entry.value.proof || entry.value.origin!==origin || entry.value.expires<=Date.now()) return null;
  const value = entry.value;
  try { if (verifyMessage(value.message,signature)!==value.address) return null; }
  catch { return null; }
  const token=secret();
  value.proof=hash(token);
  value.expires=Date.now()+86400000;
  if (!await writeRecord("auth",value,entry.etag)) return null;
  return {address:value.address, session:id+"."+token,expires:value.expires};
}

export async function accountFor(req:Request) {
  const session=req.headers.get("x-x1-session") || "";
  if (!/^[a-f0-9-]{36}\.[a-f0-9]{48}$/.test(session)) return null;
  const [id,token]=session.split(".");
  const entry=await readRecord<Challenge>("auth",id);
  const value=entry?.value;
  return value && value.origin===originOf(req) && value.expires>Date.now() && value.proof===hash(token)
    ? hash(value.address) : null;
}

type Claim = {id:string; ride:string; expires:number; since:number};
// Serialize driver commitments across requests. An interrupted acceptance
// blocks a second assignment for at most one minute before recovery.
export async function claimDriver(account:string,trip:RecordData) {
  const slot=await readRecord<Claim>("driver-claims",account);
  const now=Date.now();
  if (slot && slot.value.expires>now && slot.value.ride!==trip.id) {
    const previous=(await load(slot.value.ride))?.value;
    if (previous?.driverAccount===account && ["assigned","arrived","ride"].includes(previous.stage)) return false;
    if (previous?.stage==="offered" && now-slot.value.since<60000) return false;
  }
  return writeRecord("driver-claims",{id:account,ride:trip.id,since:now,expires:trip.expires},slot?.etag);
}
