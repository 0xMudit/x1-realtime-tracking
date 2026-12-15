import { allowed } from "@/lib/dispatch";
import { challenge, originOf, signIn } from "@/lib/identity";

const json=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return json({error:"JSON required"},415);
  if (!await allowed(request,"auth")) return json({error:"Too many attempts. Retry in a minute."},429);
  try {
    const text=await request.text();
    if (text.length>2048) return json({error:"Invalid input"},400);
    const body=JSON.parse(text);
    const origin=originOf(request);
    if (body.action==="challenge") return json(await challenge(origin,body.address,body.chainId));
    if (body.action==="verify") {
      const session=await signIn(origin,body.id,body.signature);
      if (session) return json(session);
      return json({error:"Wrong signature, expired or used challenge."},403);
    }
  } catch { return json({error:"Could not verify wallet. Retry sign-in."},400); }
  return json({error:"Unknown action"},400);
}
