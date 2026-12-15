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
  const key=[seed,pool,balance].join("/");
  const started=performance.now();
  let run=cache.get(key);
  if(!run) {
    run=simulate(seed,pool,balance);
    if(cache.size>=8) cache.delete(cache.keys().next().value!);
    cache.set(key,run);
  }
  return Response.json({run,serverTime:Date.now(),computeMs:Math.round(performance.now()-started)},
    {headers:{"Cache-Control":"no-store"}});
}
