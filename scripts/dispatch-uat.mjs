import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";

const base = process.argv[2] || "http://127.0.0.1:3195";
let count=0;
async function call(path,body,status=200,token) {
  const response=await fetch(base+"/api/"+path,{method:"POST",headers:{
    "Content-Type":"application/json",...(token && {authorization:"Bearer "+token}),
  }, body:JSON.stringify(body)});
  const data=await response.json();
  assert.equal(response.status,status,body.action+" expected "+status+" got "+response.status+" "+(data.error||""));
  count++;
  return data;
}
const retired = await fetch(base+"/api/identity",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"challenge"})});
assert.equal(retired.status,404);
const pickup={name:"Connaught Place",point:[28.6328,77.2197]};
const destination={name:"Test stop",point:[28.6302,77.2179]};
const candidates=[2,1].map(i=>{
  const position=[28.6328+i*.004,77.2197];
  return {id:"CAB-0"+i,position,approach:{points:[position,pickup.point],distance:550*i,duration:80}};
});
const plan={pickup,destination,candidates,manual:true,stops:[],kind:"cab",departure:0,
  road:{points:[pickup.point,destination.point],distance:350,duration:38}};
const create=(data,status=201)=>call("journeys",{action:"create",plan:data},status);
await create({...plan,verified:true},410);
await create({...plan,kind:"bus"},400);
const t=await create(plan);
if(process.env.EXPECT_REDIS==="1") assert.equal(t.dispatch,"redis");
assert.equal(t.stage,"offered");
assert.equal(t.candidate.id,"CAB-01");
assert(!t.verified);
const act=(trip,name,token,status=200,extra={})=>call("journeys",{id:trip.id,action:name,revision:trip.revision,candidate:trip.candidate.id,...extra},status,token);
const {token,pin,invites}=t;
await act(t,"read",null,403);
await act(t,"recover",null,410);
await act(t,"accept",invites.viewer,403);
const assigned=await act(t,"accept",invites.driver);
assert.equal(assigned.stage,"assigned");
assert(!assigned.pin && !assigned.riderAccount && !assigned.driverAccount);
await create(plan,409);
const arrived=await act(assigned,"arrive",invites.driver);
await act(arrived,"start",invites.viewer,403,{pin});
const riding=await act(arrived,"start",invites.driver,200,{pin});
assert.equal(riding.stage,"ride");
const restored=await act(riding,"read",token);
assert.equal(restored.access,"owner");
console.log("PASS guest booking, exclusive reservation, private links, PIN and retired login");
await wait(Math.max(0,30500-(Date.now()-restored.since)));
const checkout=await act(restored,"read",token);
assert.equal(checkout.stage,"checkout");
const refused=await act(checkout,"checkout",token,200,{scenario:"decline"});
assert.equal(refused.stage,"checkout");
assert(refused.warning && !refused.payment);
const paid=await act(checkout,"checkout",token,200,{amount:1});
assert.equal(paid.payment.amount,t.fare*100);
assert.equal(paid.payment.status,"paid");
assert.equal((await act(checkout,"checkout",token)).payment.reference,paid.payment.reference);
await act(paid,"refund",invites.driver,403);
await act(paid,"refund",invites.viewer,403);
const refunded=await act(paid,"refund",token);
assert.equal(refunded.payment.status,"refunded");
assert.equal((await act(paid,"refund",token)).revision,refunded.revision);
assert(!(await act(refunded,"read",invites.viewer)).payment);
console.log("PASS decline, amount verification, payment and refund replay, private receipt");
console.log("PASS",count,"HTTP checks");
