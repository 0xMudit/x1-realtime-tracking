import {localNetwork} from "@/lib/local-network";
import type {Point} from "@/shared/geo-client";
import {simulate} from "@/lib/rush-engine";
import {allowed} from "@/lib/dispatch";
import type {Run} from "@/shared/rush";

export const runtime="nodejs";
const cache=new Map<string,Run>();

export async function GET(request:Request) {
  if(!await allowed(request,"read")) return Response.json({error:"Retry shortly."},{status:429});
  const params=new URL(request.url).searchParams;
  const seed=Number(params.get("seed")??21);
  if(!Number.isInteger(seed) || seed<1 || seed>32) return Response.json({error:"Unknown scenario."},{status:400});
  const pool=params.get("pool")!=="0",balance=params.get("balance")!=="0";
  let center:Point|undefined;
  if(params.has("lat") || params.has("lon")) {
    const lat=Number(params.get("lat")), lon=Number(params.get("lon"));
    if(!params.get("lat") || !params.get("lon") || !(Math.abs(lat)<=84 && Math.abs(lon)<=180))
      return Response.json({error:"Invalid area."},{status:400});
    center=[+lat.toFixed(2),+lon.toFixed(2)];
  }
  const key=[seed,pool,balance,center?.join(",")].join("/");
  const started=performance.now();
  let run=cache.get(key);
  if(!run) {
    try {
      const network=center?await localNetwork(center):undefined;
      run={...simulate(seed,pool,balance,network),center};
    } catch {
      return Response.json({error:"No connected local roads. Retry or switch to Delhi."},{status:503});
    }
    if(cache.size>=8) cache.delete(cache.keys().next().value!);
    cache.set(key,run);
  }
  return Response.json({run,serverTime:Date.now(),computeMs:Math.round(performance.now()-started)},
    {headers:{"Cache-Control":"no-store"}});
}
