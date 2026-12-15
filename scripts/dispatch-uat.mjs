import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { Wallet } from "ethers";

const base = process.argv[2] || "http://127.0.0.1:3195";
let count=0;
async function call(path,body,status=200,token,session) {
  const response=await fetch(base+"/api/"+path,{method:"POST",headers:{
    "Content-Type":"application/json",...(token && {authorization:"Bearer "+token}),...(session && {"x-x1-session":session}),
  }, body:JSON.stringify(body)});
  const data=await response.json();
  assert.equal(response.status,status,body.action+" expected "+status+" got "+response.status+" "+(data.error||""));
  count++;
  return data;
}
async function login(wallet) {
  const {id,message}=await call("identity",{action:"challenge",address:wallet.address,chainId:1});
  assert.equal(message.split(" ")[0],new URL(base).host);
  const signature=await wallet.signMessage(message);
  await call("identity",{action:"verify",id,signature:await Wallet.createRandom().signMessage(message)},403);
  const data=await call("identity",{action:"verify",id,signature});
  await call("identity",{action:"verify",id,signature},403);
  assert.equal(data.address,wallet.address);
  return data.session;
}
const riderWallet=Wallet.createRandom();
const owner=await login(riderWallet), driver=await login(Wallet.createRandom());
console.log("PASS domain-bound wallet proof, wrong signer and replay rejection");
const pickup={name:"Connaught Place",point:[28.6328,77.2197]};
const destination={name:"Test stop",point:[28.6302,77.2179]};
const candidates=[2,1].map(i=>{
  const position=[28.6328+i*.004,77.2197];
  return {id:"CAB-0"+i,position,approach:{points:[position,pickup.point],distance:550*i,duration:80}};
});
const plan={pickup,destination,candidates,verified:true,manual:false,stops:[],kind:"cab",departure:0,
  road:{points:[pickup.point,destination.point],distance:350,duration:38}};
const create=(data,session,status=201)=>call("journeys",{action:"create",plan:data},status,undefined,session);
await create(plan,null,403);
await create({...plan,kind:"bus"},owner,400);
const t=await create(plan,owner);
console.log("Dispatch source",t.dispatch);
if(process.env.EXPECT_REDIS==="1") assert.equal(t.dispatch,"redis");
assert.equal(t.stage,"offered");
assert.equal(t.candidate.id,"CAB-01");
assert.equal(t.verified,true);
const act=(trip,name,token,user,status=200,extra={})=>call("journeys",{id:trip.id,action:name,revision:trip.revision,candidate:trip.candidate.id,...extra},status,token,user);
const {token,pin,invites}=t;
await act(t,"read",token,null,403);
await act(t,"accept",token,owner,403);
await act(t,"accept",invites.driver,owner,403);
await act(t,"accept",invites.driver,null,403);
let assigned=await act(t,"accept",invites.driver,driver);
assert.equal(assigned.stage,"assigned");
assert(!assigned.pin && !assigned.riderAccount && !assigned.driverAccount);
const other=await create({...plan,candidates:[{...candidates[0],id:"CAB-03"}]},owner);
await act(other,"accept",other.invites.driver,driver,409);
await act(other,"cancel",other.token,owner);
await act(assigned,"arrive",invites.driver,owner,403);
assigned=await act(assigned,"arrive",invites.driver,driver);
await act(assigned,"start",token,owner,403,{pin});
const riding=await act(assigned,"start",invites.driver,driver,200,{pin});
assert.equal(riding.stage,"ride");
console.log("PASS verified assignment, role separation, exclusive driver and pickup PIN");
const restored=await call("journeys",{action:"recover",id:t.id},200,null,await login(riderWallet));
assert.equal(restored.token,token);
assert.equal((await call("journeys",{action:"recover",id:t.id},200,null,driver)).token,invites.driver);
await call("journeys",{action:"recover",id:t.id},403,null,await login(Wallet.createRandom()));
console.log("PASS fresh login and ride recovery for both roles");
await wait(Math.max(0,30500-(Date.now()-restored.since)));
const checkout=await act(restored,"read",token,owner);
assert.equal(checkout.stage,"checkout");
const refused=await act(checkout,"checkout",token,owner,200,{scenario:"decline"});
assert.equal(refused.stage,"checkout");
assert(refused.warning && !refused.payment);
const paid=await act(checkout,"checkout",token,owner,200,{amount:1});
assert.equal(paid.payment.amount,t.fare*100);
assert.equal(paid.payment.status,"paid");
assert.equal((await act(checkout,"checkout",token,owner)).payment.reference,paid.payment.reference);
await act(paid,"refund",invites.driver,driver,403);
await act(paid,"refund",invites.viewer,null,403);
const refunded=await act(paid,"refund",token,owner);
assert.equal(refunded.payment.status,"refunded");
assert.equal((await act(paid,"refund",token,owner)).revision,refunded.revision);
assert(!(await act(refunded,"read",invites.viewer)).payment);
console.log("PASS decline, amount verification, payment and refund replay, private receipt");
console.log("PASS",count,"HTTP checks");
