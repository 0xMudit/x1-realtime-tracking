import {createHash,randomBytes} from "node:crypto";
import {ConvoyError,invitation,km,statuses,vehicles,type Board,type Person,type Session,type Update,type Fix} from "../shared/convoy";

export type Room=Omit<Board,"now"|"invite"> & {leases:Record<string,string>; keys:Record<string,string>; link:string};
const hex=(n:number)=>randomBytes(n).toString("hex");
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
function reject(text:string,code=400):never{throw new ConvoyError(text,code);}
function label(v:unknown,max=44){
  if(typeof v!=="string" || !v.trim() || v.trim().length>max || /[\x00-\x1f]/.test(v))reject("Enter a short, single-line name.");
  return v.trim();
}
function validateFix(f:Fix|undefined,now:number):Fix{
  if(!f || ![f.lat,f.lng,f.at,f.accuracy].every(Number.isFinite) || Math.abs(f.lat)>90 || Math.abs(f.lng)>180 ||
    f.at>now+30000 || f.at<now-120000 || f.accuracy<0 || f.accuracy>5000)reject("Waiting for a recent GPS fix. Check your device time and location settings.");
  return {lat:f.lat,lng:f.lng,accuracy:f.accuracy,at:Math.min(now,f.at)};
}
export function startRoom(u:Update,now:number):Room{
  const hours=u.hours??8;
  if(![2,8,24].includes(hours))reject("Choose a valid expiry.");
  return {room:hex(16),title:label(u.title??"Road trip"),destination:u.destination===undefined?"":label(u.destination,72),expires:now+hours*3600000,
    version:0,people:[],leases:{},keys:{},link:hex(20),regroup:false};
}
export function change(r:Room,u:Update,s:Session|undefined,now:number,creating=false){
  if(now>=r.expires)reject("This convoy has ended or expired.",410);
  let lease:string|undefined;
  let session:Session|undefined;
  let me:Person|undefined;
  if(creating || u.action==="join"){
    if(!creating && invitation(u.invite||"")!==r.room+"."+r.link)reject("This invitation is no longer valid.",403);
    if(r.people.length>=20)reject("This convoy has reached 20 members.",409);
    // Joins are serialized under the room lock, including simultaneous unnamed guests.
    const names=new Set(r.people.map(p=>p.name.toLowerCase()));
    let n=1;
    while(names.has("guest "+n))n++;
    const name=label(u.name??(creating?"Trip lead":"Guest "+n),24);
    if(names.has(name.toLowerCase()))reject("That name is taken. Try another in options.",409);
    const vehicle=u.vehicle??(creating?"Car":"Viewer");
    if(!vehicles.includes(vehicle) || (creating && vehicle==="Viewer"))reject("Choose a vehicle.");
    me={id:hex(10),name,vehicle,role:creating?"Lead":vehicle==="Viewer"?"Viewer":"Member"};
    session={room:r.room,me:me.id,token:hex(32),expires:r.expires};
    r.keys[me.id]=hash(session.token);
    r.people.push(me);
  }else{
    me=r.people.find(p=>p.id===s?.me);
    if(!me || !s || r.keys[me.id]!==hash(s.token))reject("You no longer have access to this convoy.",403);
    const lead=me.role==="Lead";
    if(["remove","rotate","end","sweeper","regroup","stop"].includes(u.action)&&!lead)reject("Only the lead can do that.",400);
    if(me.role==="Viewer" && !["read","leave"].includes(u.action))reject("Viewers cannot share a position or change the convoy.");
    switch(u.action){
      case "read":break;
      case "end":return {destroy:true};
      case "leave":
      case "remove":{
        const id=u.action==="leave"?me.id:u.target;
        const target=r.people.find(p=>p.id===id);
        if(!target || target.role==="Lead")reject("The lead can end the convoy.");
        r.people=r.people.filter(p=>p!==target);
        delete r.keys[target.id];delete r.leases[target.id];
        if(u.action==="remove")r.link=hex(20);
        break;
      }
      case "sweeper":{
        const person=r.people.find(p=>p.id===u.target);
        if(!person || !["Member","Sweeper"].includes(person.role))reject("Choose a travelling member.");
        const selected=person.role==="Sweeper";
        for(const p of r.people)if(p.role==="Sweeper")p.role="Member";
        if(!selected)person.role="Sweeper";
        break;
      }
      case "rotate":r.link=hex(20);break;
      case "regroup":r.regroup=!r.regroup;break;
      case "stop":
        if(u.pin && (!me.fix || now-me.fix.at>75000))reject("Share a fresh position before pinning a stop.");
        r.stop=u.name?{name:label(u.name,60),fix:u.pin?me.fix:undefined}:undefined;
        break;
      case "status":
        if(!statuses.some(v=>v===u.status))reject("Unknown travel status.");
        me.status=u.status as Person["status"];
        break;
      case "share":
        lease=hex(16);r.leases[me.id]=lease;
        break;
      case "pause":
        delete r.leases[me.id];
        delete me.fix;delete me.trail;delete me.stoppedAt;
        if(lead && r.stop)delete r.stop.fix;
        break;
      case "fix":{
        if(!u.lease || r.leases[me.id]!==u.lease)reject("Location sharing stopped.",409);
        const fix=validateFix(u.fix,now);
        const old=me.fix;
        if(old && fix.at<=old.at)break;
        const trail=me.trail??[];
        const anchor=trail.at(-1);
        if(!old || fix.at-old.at>75000 || !anchor || km(anchor,fix)>.08)me.stoppedAt=fix.at;
        if(!anchor || km(anchor,fix)>.08 || fix.at-anchor.at>300000)me.trail=[...trail.slice(-29),fix];
        me.fix=fix;
        break;
      }
      default:reject("Unknown action.");
    }
  }
  if(u.action!=="read")r.version++;
  if(u.action==="leave")return {left:true};
  const {room,title,destination,people,regroup,stop,expires,version}=r;
  const board:Board={room,title,destination,people,regroup,stop,expires,version,now,
    invite:me.role==="Lead"?room+"."+r.link:undefined};
  return {board,session,lease};
}
