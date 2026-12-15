export const cases=["Disconnect driver","Duplicate payment","Delay GPS by 30s","Disconnect passenger","Redis outage","10,000 requests"] as const;
export type Exercise=typeof cases[number];

export class SandboxLedger {
  private ledger=new Map<string,string>();
  approve(id:string){
    if(!this.ledger.has(id))this.ledger.set(id,"X1-"+(this.ledger.size+1));
    return this.ledger.get(id)!;
  }
  get charges(){return this.ledger.size;}
}

// A deterministic virtual clock keeps a delayed packet test repeatable.
export class Feed {
  private seq=0;
  private fixed=0;
  rejected=0;
  read(now:number){return {age:now-this.fixed,stale:now-this.fixed>5000,seq:this.seq};}
  write(sequence:number,stamp:number){
    if(sequence<=this.seq){this.rejected++;return false;}
    this.seq=sequence;this.fixed=stamp;return true;
  }
}
export async function exercise(which:Exercise){
  const feed=new Feed(),ledger=new SandboxLedger();
  if(which!=="10,000 requests")feed.write(1,0);
  const lines:string[]=[];
  let hits=0,lookups=0,lag=0,now=0;
  const start=performance.now();
  if(which==="Disconnect driver"){
    const stale=feed.read(16000);
    lines.push("16s without a fix · "+(stale.stale?"stale":"fresh"));
    feed.write(2,17000);now=17100;
    lines.push("Driver rejoined · new fix "+feed.read(now).seq);
  }else if(which==="Duplicate payment"){
    const receipts=Array.from({length:2},()=>ledger.approve("ride"));
    lines.push("Two approvals · "+receipts.join(" and "),ledger.charges+" charge recorded");
  }else if(which==="Delay GPS by 30s"){
    feed.write(3,31000);feed.write(2,1000);now=31150;lag=30000;
    lines.push("Fix 3 arrived before fix 2",feed.rejected+" late fix rejected · still at "+feed.read(now).seq);
  }else if(which==="Disconnect passenger"){
    let snapshot=feed.read(0);
    for(let i=2;i<=12;i++)feed.write(i,i*1000);
    lines.push("Offline at sequence "+snapshot.seq);
    now=12250;snapshot=feed.read(now);
    lines.push("Reconnected from snapshot "+snapshot.seq+" · skipped 10 intermediate updates");
  }else if(which==="Redis outage"){
    const cache=new Map([["cab","CAB-01"]]);
    const shortlist=(online:boolean)=>{
      lookups++;
      const result=online?cache.get("cab"):undefined;
      if(result)hits++;
      return result??["CAB-01","CAB-02"][0];
    };
    lines.push("Offline · local shortlist "+shortlist(false),"Restored · cache returned "+shortlist(true));
  }else{
    // Exercise Fetch request parsing and event ordering in batches, never on a public endpoint.
    const handle=async(req:Request)=>{
      const {n}=await req.json();
      return new Response(null,{status:feed.write(n,n)?204:409});
    };
    let accepted=0;
    for(let i=1;i<=10000;i++){
      const req=new Request("https://isolated.invalid/fixes",{method:"POST",body:JSON.stringify({n:i})});
      if((await handle(req)).ok)accepted++;
      if(i%200===0)await new Promise(resolve=>setTimeout(resolve,0));
    }
    now=10000;
    lines.push(accepted.toLocaleString("en-US")+" in-memory requests accepted",Math.round(accepted*1000/Math.max(1,performance.now()-start)).toLocaleString("en-US")+" req/s on this device · zero network requests");
  }
  return {which,lines,ms:performance.now()-start,age:now?feed.read(now).age:null,lag,duplicates:feed.rejected,
    hit:lookups?hits/lookups*100:null};
}
