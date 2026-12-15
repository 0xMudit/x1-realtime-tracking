import {Pool} from "pg";
import {allowed} from "@/lib/dispatch";
import {change,startRoom,type Room} from "@/lib/convoy-room";
import {ConvoyError,invitation,type Update} from "@/shared/convoy";

const url=process.env.CONVOY_DATABASE_URL||process.env.DATABASE_URL;
const pool=new Pool({connectionString:url?.replace("sslmode=require","sslmode=verify-full"),
  max:3,connectionTimeoutMillis:9000,idleTimeoutMillis:12000,statement_timeout:7000});
pool.on("error",()=>console.warn("Convoy database connection closed"));
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const gone=()=>reply({error:"This convoy has ended or expired."},410);
const unavailable=()=>reply({error:"Convoy service is unavailable. Try again shortly."},503);
const cleanup=()=>pool.query("DELETE FROM x1_convoy.rooms WHERE expires <= now()");
export async function GET(request:Request){
  const key=process.env.CRON_SECRET;
  if(!key || request.headers.get("authorization")!=="Bearer "+key)return reply({},403);
  try{await cleanup();return reply({ok:true});}catch{return unavailable();}
}
export async function POST(req:Request){
  if(!url)return unavailable();
  if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({},415);
  if(Number(req.headers.get("content-length"))>4096)return reply({},413);
  const raw=await req.text();
  if(raw.length>4096)return reply({},413);
  let u:Update & {room?:string;me?:string};
  try{u=JSON.parse(raw);}catch{return reply({},400);}
  if(!u || typeof u.action!=="string")return reply({},400);
  const create=u.action==="create",join=u.action==="join",read=u.action==="read";
  const id=join && typeof u.invite==="string"?invitation(u.invite).split(".")[0]:u.room;
  const token=req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(!create && (!id || typeof id!=="string" || !/^[a-f0-9]{32}$/.test(id)))return reply({error:"Invalid convoy link."},400);
  if(!create && !join && (!token || typeof u.me!=="string"))return reply({error:"Please rejoin the convoy."},403);
  try{
    if(!await allowed(req,create||join?"book":read||u.action==="fix"?"read":"write"))
      return reply({error:"Too many requests. Retry in a minute."},429);
    if(create){
      const now=Date.now(),room=startRoom(u,now);
      const result=change(room,u,undefined,now,true);
      await pool.query(`WITH expired AS (DELETE FROM x1_convoy.rooms WHERE expires <= now())
        INSERT INTO x1_convoy.rooms VALUES ($1,to_timestamp($2::double precision/1000),$3)`,[room.room,room.expires,room]);
      return reply(result,201);
    }
    const client=await pool.connect();
    try{
      // Serialize membership, revocation and GPS updates for one room only.
      if(!read)await client.query("BEGIN");
      const row=await client.query("SELECT state FROM x1_convoy.rooms WHERE id=$1 AND expires>now()"+(read?"":" FOR UPDATE"),[id]);
      const room:Room=row.rows[0]?.state;
      if(!room){if(!read)await client.query("ROLLBACK");return gone();}
      const result=change(room,u,join?undefined:{room:id!,me:u.me!,token:token!,expires:room.expires},Date.now());
      if(!read){
        if(result.destroy)await client.query("DELETE FROM x1_convoy.rooms WHERE id=$1",[id]);
        else await client.query("UPDATE x1_convoy.rooms SET state=$2 WHERE id=$1",[id,room]);
        await client.query("COMMIT");
      }
      return reply(result);
    }catch(e){if(!read)await client.query("ROLLBACK");throw e;}
    finally{client.release();}
  }catch(e){
    if(e instanceof ConvoyError)return reply({error:e.message},e.code);
    return unavailable();
  }
}
