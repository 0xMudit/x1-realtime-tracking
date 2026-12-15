// Two visitors watch one synthetic pickup district while booking the same cab.
import {latLngToCell} from "h3-js";
import assert from "node:assert/strict";

const base=process.argv[2]??"http://localhost:3000";
const pickup={point:[28.655,77.36],name:"Sample pickup"};
const destination={point:[28.665,77.36],name:"Sample stop"};
const position=[28.653,77.36];
const id="CAB-02";
const plan={pickup,destination,kind:"cab",manual:false,departure:0,requestedVehicle:id,stops:[],
  road:{points:[pickup.point,destination.point],distance:1200,duration:180},
  candidates:[{id,position,approach:{points:[position,pickup.point],distance:240,duration:50}}]};
const url=base+"/api/city?cell="+latLngToCell(...pickup.point,8);
const post=(data,token)=>fetch(base+"/api/journeys",{method:"POST",
  headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
  body:JSON.stringify(data)});
const stop=new AbortController();
async function* observe(){
  // Reconnect when the server rotates a short-lived stream.
  while(!stop.signal.aborted){
    const res=await fetch(url+"&stream=1",{signal:AbortSignal.any([stop.signal,AbortSignal.timeout(35000)])});
    assert(res.ok && res.headers.get("content-type").includes("text/event-stream"));
    let buffer="";
    for await(const text of res.body.pipeThrough(new TextDecoderStream())){
      buffer+=text;
      const messages=buffer.split("\n\n");
      buffer=messages.pop();
      for(const message of messages){
        if(!message.startsWith("data: "))continue;
        const board=JSON.parse(message.slice(6));
        assert.deepEqual(Object.keys(board).sort(),["held","time"]);
        yield board.held.includes(id);
      }
    }
  }
}
const visitors=[observe(),observe()];
async function check(held){
  await Promise.all(visitors.map(async feed=>{
    for(let n=0;n<4;n++)if((await feed.next()).value===held)return;
    assert.fail("Reservation update missed");
  }));
}
const release=trip=>post({action:"cancel",id:trip.id,candidate:id,revision:trip.revision},trip.token);
let winners=[];
try{
  await check(false);
  const health=await (await fetch(base+"/api/city?metrics=1")).json();
  assert(Number.isInteger(health.streams));
  if(["localhost","127.0.0.1"].includes(new URL(base).hostname))assert(health.streams>=2);
  const responses=await Promise.all(visitors.map(()=>post({action:"create",plan})));
  winners=await Promise.all(responses.filter(r=>r.status===201).map(r=>r.json()));
  assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
  await check(true);
  assert((await release(winners[0])).ok);
  winners=[];
  await check(false);
  console.log("PASS two live feeds, exclusive reservation and release",health);
}finally{
  stop.abort();
  await Promise.all(winners.map(release));
}
