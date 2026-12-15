// Local test adapter for the Upstash /multi-exec payload. Commands execute on Redis 7.
import assert from "node:assert/strict";
import {createClient} from "redis";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {randomUUID} from "node:crypto";
import {setTimeout as wait} from "node:timers/promises";
import {resolve} from "node:path";

const cwd=resolve(process.argv[2]||".");
const redis=createClient({url:"redis://127.0.0.1:16394",socket:{reconnectStrategy:false}});
await redis.connect();
const apiKey=randomUUID();
const indexed=new Set();
const adapter=createServer(async (req,res)=>{
  if(req.headers.authorization!=="Bearer "+apiKey || req.url!=="/multi-exec") return res.writeHead(403).end();
  try {
    let raw="";
    for await(const part of req) raw+=part;
    const commands=JSON.parse(raw);
    const multi=redis.multi();
    for(const cmd of commands){
      assert(["GEOADD","EXPIRE","GEOSEARCH","TTL","INCR"].includes(cmd[0]) && cmd[1].startsWith("x1:"));
      multi.addCommand(cmd.map(String));
      if(cmd[0]==="GEOADD") indexed.add(cmd[1]);
    }
    const rows=await multi.exec();
    res.setHeader("content-type","application/json");
    res.end(JSON.stringify(rows.map(result=>({result}))));
  } catch {res.writeHead(500).end();}
});
await new Promise(r=>adapter.listen(0,"127.0.0.1",r));
const base="http://localhost:3195";
const env={...process.env,KV_REST_API_URL:"http://127.0.0.1:"+adapter.address().port,KV_REST_API_TOKEN:apiKey,
  STRIPE_SECRET_KEY:"sk_test_local_fixture",STRIPE_WEBHOOK_SECRET:"whsec_local_fixture",
  BLOB_READ_WRITE_TOKEN:"",VERCEL:""};
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3195"],{cwd,env,stdio:"inherit",windowsHide:true});
try{
  for(let i=0;i<80;i++) {
    if (server.exitCode!==null) throw Error("Next server stopped");
    if(await fetch(base+"/demo").then(r=>r.ok).catch(()=>false)) break;
    await wait(500);
  }
  const event=JSON.stringify({type:"checkout.session.completed",livemode:false,data:{object:{}}});
  const hook=(signature)=>fetch(base+"/api/payments/webhook",{method:"POST",body:event,headers:{"stripe-signature":signature}});
  assert.equal((await hook("invalid")).status,400);
  const {default:Stripe}=await import("stripe");
  const sign=(live=false)=>new Stripe(env.STRIPE_SECRET_KEY).webhooks.generateTestHeaderString({payload:live?event.replace("false","true"):event,secret:env.STRIPE_WEBHOOK_SECRET});
  assert.equal((await hook(sign(true))).status,400);
  assert.equal((await hook(sign())).status,204);
  console.log("PASS Stripe signed fixture, tamper rejection and invalid signature");
  const uat=spawn(process.execPath,["scripts/dispatch-uat.mjs",base],{env:{...process.env,EXPECT_REDIS:"1"},stdio:"inherit",windowsHide:true});
  assert.equal(await new Promise(r=>uat.on("exit",r)),0);
  assert(indexed.size>=2);
  for(const key of indexed){
    const ttl=await redis.ttl(key);
    assert(ttl>0 && ttl<=60);
    assert.equal(await redis.zCard(key),2);
  }
  const testKey="x1:uat:"+randomUUID();
  await redis.sendCommand(["GEOADD",testKey,"77.2197","28.637","close","77.2197","28.66","far"]);
  await redis.expire(testKey,60);
  assert.deepEqual(await redis.sendCommand(["GEOSEARCH",testKey,"FROMLONLAT","77.2197","28.6328","BYRADIUS","2","KM","ASC"]),["close"]);
  await redis.del(testKey);
  console.log("PASS Redis GEO radius, type, nearest driver and TTL");
  const ttl=Math.max(...await Promise.all([...indexed].map(k=>redis.ttl(k))));
  await wait((ttl+2)*1000);
  for(const key of indexed) assert.equal(await redis.exists(key),0);
  console.log("PASS actual dispatch keys expired");
} finally {server.kill();adapter.close();await redis.quit();}
