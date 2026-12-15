import assert from "node:assert/strict";
const base=process.argv[2]||"http://localhost:3475";
async function call(action,s,extra={},expected=200){
  const res=await fetch(base+"/api/convoy",{method:"POST",redirect:"error",
    headers:{"Content-Type":"application/json",...(s?{Authorization:"Bearer "+s.token}:{})},
    body:JSON.stringify({action,room:s?.room,me:s?.me,...extra})});
  assert.equal(res.status,expected,action+" status "+res.status);
  const result=await res.json();
  if(result.board){
    assert(!result.board.keys && !result.board.leases && !result.board.link);
    if(!["create","join"].includes(action))assert(!result.session);
  }
  return result;
}
const created=await call("create",null,{title:"X1 synthetic check",destination:"Test gate",name:"Lead",vehicle:"Car",hours:2},201);
const lead=created.session,invite=created.board.invite;
let closed=false;
try{
  const join=(name,vehicle="Bike",link=invite,status)=>call("join",null,{name,vehicle,invite:link},status);
  const [m,v]=await Promise.all([join(undefined,"Bike"),call("join",null,{invite})]);
  assert.notEqual(m.board.people.find(p=>p.id===m.session.me).name,v.board.people.find(p=>p.id===v.session.me).name);
  assert.equal(v.board.people.find(p=>p.id===v.session.me).role,"Viewer");
  const member=m.session,viewer=v.session;
  assert(!v.board.invite && !m.board.invite);
  await call("share",viewer,{},400);
  await call("end",member,{},400);
  await call("read",{...member,me:lead.me},{},403);
  assert.equal((await call("read",lead)).board.people.length,3);
  console.log("PASS concurrent joins, guest isolation, viewer and lead permissions");
  const {lease}=await call("share",member);
  const fix={lat:23.16,lng:79.94,at:Date.now()-5000,accuracy:10};
  await call("fix",member,{lease,fix});
  await call("fix",member,{lease,fix:{...fix,lat:26,at:fix.at-1000}});
  assert.equal((await call("read",viewer)).board.people.find(p=>p.id===member.me).fix.lat,23.16);
  await call("sweeper",lead,{target:member.me});
  await call("stop",lead,{name:"Test gate"});
  await call("regroup",lead);
  const snapshot=(await call("status",member,{status:"Taking a break"})).board;
  assert(snapshot.regroup && snapshot.stop.name==="Test gate");
  assert.equal(snapshot.people.find(p=>p.id===member.me).role,"Sweeper");
  await call("pause",member);
  await call("fix",member,{lease,fix},409);
  const hidden=(await call("read",viewer)).board.people.find(p=>p.id===member.me);
  assert(!hidden.fix && !hidden.trail);
  console.log("PASS GPS ordering, sweeper, stop, regroup, pause and delayed update rejection");
  await call("remove",lead,{target:viewer.me});
  await call("read",viewer,{},403);
  await join("Old link","Viewer",invite,403);
  await call("leave",member);
  assert.equal((await call("read",lead)).board.people.length,1);
  await call("end",lead);closed=true;
  await call("read",lead,{},410);
  console.log("PASS revocation, invitation replacement, leave and room deletion");
}finally{if(!closed)await call("end",lead);}
