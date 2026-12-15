import {createServer} from "node:http";
import {channel,redis,sql,kafka,setup,latest,metrics,messages,validId,valid} from "./core.mjs";

// One buffered fix per slow connection. Never stall another subscriber.
export function sink(stream){
  let last=0,blocked=false,pending;
  function send(event){
    if(!event || event.seq<=last)return;
    if(blocked){
      if(!pending || pending.seq<event.seq)pending=event;
      return;
    }
    last=event.seq;
    blocked=!stream.write("id: "+last+"\ndata: "+JSON.stringify(event)+"\n\n");
    if(blocked)stream.once("drain",()=>{
      blocked=false;
      const next=pending;pending=undefined;
      send(next);
    });
  }
  return send;
}
export async function gateway(port,host="127.0.0.1"){
  if(host!=="127.0.0.1" && (process.env.X1_GATEWAY_TOKEN?.length??0)<32)throw Error("A gateway secret is required");
  const cache=redis(),sub=redis();
  const producer=kafka.producer();
  const rooms=new Map();
  await Promise.all([cache.connect(),sub.connect(),producer.connect()]);
  await sub.subscribe(channel,raw=>{
    const event=JSON.parse(raw);
    for(const send of rooms.get(event.trip)??[])send(event);
  });
  sub.on("ready",async()=>{
    for(const [trip,readers] of rooms){
      const snapshot=await latest(cache,trip).catch(()=>null);
      for(const send of readers)send(snapshot);
    }
  });
  const server=createServer(async(req,res)=>{
    const json=(status,value)=>{res.writeHead(status,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(value));};
    try{
      if(req.method==="GET" && req.url==="/healthz")return json(200,{ready:true});
      if(process.env.X1_GATEWAY_TOKEN && req.headers.authorization!=="Bearer "+process.env.X1_GATEWAY_TOKEN)return json(401,{});
      const [path,trip]=req.url.slice(1).split("/");
      if(req.method==="GET" && path==="metrics")return json(200,await metrics(cache));
      if(req.method==="POST" && path==="events"){
        if(!req.headers["content-type"]?.startsWith("application/json"))return json(415,{});
        let body="";
        for await(const chunk of req){body+=chunk;if(body.length>262144)return json(413,{});}
        let events;
        try{events=JSON.parse(body);}catch{return json(400,{});}
        if(!Array.isArray(events)||!events.length||events.length>1000||!events.every(valid))return json(400,{});
        await producer.send(messages(events));
        return json(202,{accepted:events.length});
      }
      if(req.method!=="GET"||!validId(trip))return json(404,{});
      if(path==="latest"){
        const e=await latest(cache,trip);return json(e?200:404,e??{});
      }
      if(path!=="stream")return json(404,{});
      res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-store"});
      res.flushHeaders();
      const send=sink(res);
      if(!rooms.has(trip))rooms.set(trip,new Set());
      const readers=rooms.get(trip);
      readers.add(send);
      res.on("close",()=>{readers.delete(send);if(!readers.size)rooms.delete(trip);});
      send(await latest(cache,trip));
    }catch{if(res.headersSent)res.end();else json(503,{error:"Service unavailable"});}
  });
  await new Promise((resolve,reject)=>server.once("error",reject).listen(port,host,resolve));
  return {port:server.address().port,async stop(){
    server.closeAllConnections();server.close();sub.destroy();cache.destroy();await producer.disconnect();
  }};
}
if(import.meta.main || process.argv[1]?.endsWith("gateway.mjs")){
  await setup();
  const server=await gateway(Number(process.env.PORT||4321));
  console.log("X1 stream gateway listening on loopback",server.port);
  const close=async()=>{await server.stop();await sql.end();};
  process.once("SIGINT",close);
  process.once("SIGTERM",close);
}
