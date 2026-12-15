export type Fix = {lat:number; lng:number; at:number; accuracy:number; speed?:number};
export type Person = {
  id:string; name:string; vehicle:string; role:"Lead"|"Member"|"Sweeper"|"Viewer";
  fix?:Fix; stoppedAt?:number; trail?:Fix[]; status?:"Ready"|"Taking a break"|"Need to regroup"|"Arrived";
};
export type Session = {room:string; me:string; token:string; expires:number};
export type Board = {
  room:string; title:string; destination:string; expires:number; now:number; version:number;
  people:Person[]; invite?:string; stop?:{name:string; fix?:Fix}; regroup:boolean;
};
export type Update = {action:string; name?:string; vehicle?:string; title?:string; destination?:string;
  invite?:string; target?:string; status?:string; fix?:Fix; pin?:boolean; hours?:number; lease?:string};
export const vehicles=["Car","Bike","Van","Bus","Viewer"];
export const statuses=["Ready","Taking a break","Need to regroup","Arrived"] as const;
export function invitation(value:string){
  const code=value.trim().split("#").pop()!.replace(/^x1kashmir:\/\/convoy\?invite=/,"");
  return /^[a-f0-9]{32}\.[a-f0-9]{40}$/.test(code)?code:"";
}
export function km(a:Fix,b:Fix){
  const rad=Math.PI/180;
  const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function describe(p:Person,board:Board){
  if(!p.fix)return p.role==="Viewer"?"Watching":"Location off";
  const age=Math.max(0,Math.floor((board.now-p.fix.at)/1000));
  if(age>75)return "Last fix "+Math.floor(age/60)+" min ago";
  const lead=board.people.find(m=>m.role==="Lead")?.fix;
  const gap=lead && board.now-lead.at<=75000?km(p.fix,lead):0;
  if(gap>=2)return gap.toFixed(1)+" km from lead";
  if(p.stoppedAt && board.now-p.stoppedAt>=300000)return "Stopped "+Math.floor((board.now-p.stoppedAt)/60000)+" min";
  return age+"s ago · ±"+Math.ceil(p.fix.accuracy)+" m";
}
export function nextInterval(f:Fix){
  return f.speed==null||f.speed>5?5000:f.speed>1?10000:30000;
}
export class ConvoyError extends Error{
  constructor(message:string,readonly code:number){super(message);}
}
export async function convoy(base:string,u:Update,s?:Session):Promise<{board?:Board;session?:Session;lease?:string}>{
  const controller=new AbortController();
  const limit=setTimeout(()=>controller.abort(),15000);
  try{
    const response=await fetch(base+"/api/convoy",{method:"POST",signal:controller.signal,
      headers:{"Content-Type":"application/json",...(s?{Authorization:"Bearer "+s.token}:{})},
      body:JSON.stringify({...u,room:s?.room,me:s?.me})});
    const data=await response.json();
    if(!response.ok)throw new ConvoyError(data.error||"Request failed",response.status);
    return data;
  }catch(e){
    if(e instanceof ConvoyError)throw e;
    throw new ConvoyError("Connection interrupted. Check your network and retry.",0);
  }finally{clearTimeout(limit);}
}
