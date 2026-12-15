"use client";
import {useEffect,useState,useSyncExternalStore,useRef} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {ArrowLeft,ArrowUpRight,CarFront,ChevronDown,Copy,Flag,LocateFixed,MapPin,Navigation,Users,Share2,Radio,ShieldCheck} from "lucide-react";
import {QRCodeSVG} from "qrcode.react";
import {RoomClient} from "@/shared/convoy-client";
import {describe,invitation,nextInterval,statuses,vehicles,type Fix} from "@/shared/convoy";
import Preview from "./preview";
import "./style.css";

const LiveMap=dynamic(()=>import("./map"),{ssr:false,loading:()=><div className="cv-message">Loading map…</div>});
const storage="x1.convoy.v1";
function remember(s?:unknown){
  try{if(s)sessionStorage.setItem(storage,JSON.stringify(s));else sessionStorage.removeItem(storage);}catch{}
}
export default function Convoy(){
  const [client]=useState(()=>new RoomClient("",remember));
  const {board,session,busy,error,offline}=useSyncExternalStore(client.subscribe,client.snapshot,client.snapshot);
  const [ready,setReady]=useState(false);
  const [mode,setMode]=useState("create");
  const [code,setCode]=useState("");
  const [focus,setFocus]=useState("");
  const [sharing,setSharing]=useState(false);
  const [copied,setCopied]=useState(false);
  const [stop,setStop]=useState("");
  const [pin,setPin]=useState(false);
  const {send}=client;
  const watch=useRef<number|null>(null);
  const me=board?.people.find(p=>p.id===session?.me);
  const owner=me?.role==="Lead";
  const url=board?.invite?window.location.origin+"/convoy#"+board.invite:"";
  useEffect(()=>{
    const init=()=>{
      const link=invitation(location.hash);
      let saved;
      try{saved=JSON.parse(sessionStorage.getItem(storage)||"null");}catch{}
      if(link){
        setCode(link);setMode("join");
        history.replaceState(null,"","/convoy");
      }
      if(saved && (!link || saved.room===link.split(".")[0]))client.resume(saved);
      setReady(true);
    };
    init();
    function changed(){
      if(client.snapshot().session)return;
      init();
    }
    window.addEventListener("hashchange",changed);
    return ()=>window.removeEventListener("hashchange",changed);
  },[client]);
  useEffect(()=>{
    if(!session)return;
    const tick=()=>{if(!document.hidden)void send({action:"read"});};
    const timer=setInterval(tick,5000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{clearInterval(timer);document.removeEventListener("visibilitychange",tick);};
  },[session,send]);
  useEffect(()=>{
    if(!session)return;
    return ()=>{if(watch.current!==null)navigator.geolocation?.clearWatch(watch.current);watch.current=null;};
  },[session]);
  async function pause(){
    if(watch.current!==null)navigator.geolocation.clearWatch(watch.current);
    watch.current=null;setSharing(false);
    if(!await send({action:"pause"}))client.error("GPS stopped on this device. Reconnect and clear your last position.");
  }
  async function start(){
    if(!navigator.geolocation)return client.error("Location is unavailable in this browser.");
    const lease=(await send({action:"share"}))?.lease;
    if(!lease || session!==client.snapshot().session)return;
    let next=0;
    setSharing(true);
    watch.current=navigator.geolocation.watchPosition(({coords:c,timestamp})=>{
      if(Date.now()<next || watch.current===null)return;
      const fix:Fix={at:Math.round(timestamp),lat:c.latitude,lng:c.longitude,accuracy:c.accuracy,speed:c.speed??undefined};
      next=Date.now()+nextInterval(fix);
      void send({action:"fix",fix,lease});
    },e=>{
      if(e.code===1){void pause();client.error("Location blocked. Allow it in browser settings to share.");}
      else client.error("Waiting for a GPS signal. Keep this tab open.");
    },{enableHighAccuracy:true,maximumAge:5000,timeout:20000});
  }
  function finish(){
    if(!confirm(owner?"End this convoy and delete positions for everyone?":"Leave the convoy and delete your position?"))return;
    void send({action:owner?"end":"leave"}).then(r=>{if(r){setSharing(false);setCode("");setMode("create");setStop("");setFocus("");}});
  }
  const located=board?.people.filter(p=>p.fix)??[];
  const active=board && me;
  return <main className={"cv "+(active?"cv-active":"")}>
    <header><Link href="/" aria-label="Back to X1"><ArrowLeft size={17}/><b>X1</b> Kashmir</Link><span><Navigation size={16}/> Convoy</span>
      <small>{active?(offline?"Reconnecting · last known positions":"Updates every 5s"):"Private trips"}</small></header>
    <div className="cv-body">
      <section className="cv-stage">
        {active && located.length?<><LiveMap board={board} focus={focus}/><button className="cv-fit" onClick={()=>setFocus("")}><LocateFixed size={16}/> Show everyone</button></>:<Preview empty={!!active}/>}
      </section>
      <section className="cv-panel">
        {error&&<div role="alert" className="cv-error">{error}<button onClick={()=>client.error("")} aria-label="Dismiss">×</button></div>}
        {!ready?<p>Opening convoy…</p>:session&&!board?<><p>{offline?"Offline. Trying again…":"Opening convoy…"}</p><button onClick={()=>client.reset()}>Back</button></>:!active?<div className="cv-intro">
          <span className="cv-kicker"><Users size={16}/> X1 CONVOY</span>
          <h1>{mode==="create"?"Travel together.":"Join a convoy."}</h1>
          <p>{mode==="create"?"One private map for your group. Share a link, pick a meeting point and see who’s still on the way.":"Use the link your trip lead sent you. You can watch without sharing your location."}</p>
          <div className="cv-tabs">{["create","join"].map(m=><button key={m} aria-pressed={mode===m} onClick={()=>{setMode(m);client.error("");}}>{m==="create"?"Create convoy":"Join with link"}</button>)}</div>
          <form key={mode} onSubmit={async e=>{
            e.preventDefault();const data=new FormData(e.currentTarget);
            const invite=invitation(code);
            if(mode==="join"&&!invite)return client.error("Paste a complete invitation link.");
            setSharing(false);setCopied(false);setFocus("");
            await send({action:mode,name:String(data.get("name")),vehicle:String(data.get("vehicle")),
              title:String(data.get("title")),destination:String(data.get("destination")),hours:Number(data.get("hours")),invite});
          }}>
            {mode==="join"?<label>Invitation link<input required value={code} onChange={e=>setCode(e.target.value)} placeholder="Paste the link or code" autoComplete="off"/></label>:<>
              <label>Trip name<input required name="title" maxLength={44} placeholder="Weekend road trip"/></label>
              <label>Destination<input required name="destination" maxLength={72} placeholder="Pachmarhi, Madhya Pradesh"/></label></>}
            <div className="cv-pair">
              <label>Your name<input name="name" required maxLength={24} placeholder="First name"/></label>
              <label>Travelling as<select name="vehicle" defaultValue={mode==="join"?"Viewer":"Car"}>{vehicles.filter(v=>mode==="join"||v!=="Viewer").map(v=><option key={v}>{v}</option>)}</select></label>
            </div>
            {mode==="create"&&<label>Room expires in<select name="hours" defaultValue="8">{[2,8,24].map(h=><option value={h} key={h}>{h} hours</option>)}</select></label>}
            <button disabled={busy} className="cv-primary">{busy?"Connecting…":mode==="create"?"Create private convoy":"Join convoy"} <ArrowUpRight size={20}/></button>
          </form>
          <small className="cv-note"><ShieldCheck size={17}/>Location starts off. Anyone with the link can join. Only share it with people you trust.</small>
        </div>:<>
          <div className="cv-top"><span className="cv-kicker"><Radio size={16}/>{board.people.length} / 20 IN CONVOY</span><small>Ends {new Date(board.expires).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</small></div>
          <h2>{board.title}</h2><p className="cv-row"><Flag size={16}/> {board.destination}</p>
          {offline&&<p className="cv-error">Reconnecting. Positions may be out of date.</p>}
          {board.regroup&&<div className="cv-notice" role="status">Regroup requested by the lead</div>}
          {board.stop&&<div className="cv-notice"><MapPin size={16}/> Next stop · {board.stop.name}</div>}
          {me.role!=="Viewer"?<>
            <button className={sharing?"cv-stop":"cv-primary"} disabled={busy} onClick={sharing?pause:start}><LocateFixed size={18}/>{sharing?"Stop sharing":"Share my location"}</button>
            <small className="cv-note">{sharing?"Keep this tab open. Stop sharing to clear your trail.":"Sharing sends your GPS and recent trail to everyone in this room until you stop or the room ends."}</small>
            {!sharing&&me.fix&&<button onClick={pause}>Clear last position</button>}
            <label>My status<select value={me.status??"Ready"} onChange={e=>send({action:"status",status:e.target.value})}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
          </>:<small className="cv-note">Viewer mode · Your location stays private.</small>}
          {owner&&<details className="cv-details" open={board.people.length===1}>
            <summary><Share2 size={16}/> Invite people <ChevronDown size={16}/></summary>
            <input aria-label="Invitation link" readOnly value={url} onClick={e=>e.currentTarget.select()}/>
            <div className="cv-pair"><button onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopied(true);}catch{client.error("Select the invitation link to copy it.");}}}><Copy size={16}/>{copied?"Copied":"Copy link"}</button>
              <button onClick={()=>navigator.share?navigator.share({url,title:board.title}).catch(()=>{}):window.open("https://wa.me/?text="+encodeURIComponent(url),"_blank","noopener,noreferrer")}><Share2 size={16}/> Share</button></div>
            <details><summary>Show QR code</summary><QRCodeSVG value={url} size={160} marginSize={3}/></details>
            <button className="cv-link" disabled={busy} onClick={()=>{if(confirm("Replace the invitation? Old links will stop working.")){setCopied(false);void send({action:"rotate"});}}}>Replace invitation</button>
          </details>}
          <h3>Travelling together</h3>
          {board.people.map(p=><div className="cv-person" key={p.id}>
            <button aria-label={"Focus "+p.name} disabled={!p.fix} onClick={()=>setFocus(p.id)}>
              <i>{p.role==="Viewer"?<Users size={18}/>:<CarFront size={20}/>}</i>
              <span><b>{p.name}{me.id===p.id?" (you)":""}</b><small>{p.role} · {p.vehicle!=="Viewer"?p.vehicle+" · ":""}{describe(p,board)}</small>
                {p.status&&p.status!=="Ready"&&<em>{p.status}</em>}</span>
            </button>
            {owner&&p.id!==me.id&&<details><summary aria-label={"Manage "+p.name}>•••</summary>
              {p.role!=="Viewer"&&<button onClick={()=>send({action:"sweeper",target:p.id})}>{p.role==="Sweeper"?"Clear sweeper":"Make sweeper"}</button>}
              <button onClick={()=>{if(confirm("Remove this member and replace the invite?")){setCopied(false);void send({action:"remove",target:p.id});}}}>Remove</button></details>}
          </div>)}
          {owner&&<>
            <button onClick={()=>send({action:"regroup"})}>{board.regroup?"Cancel regroup":"Ask everyone to regroup"}</button>
            <details className="cv-details"><summary><MapPin size={16}/> Meeting point <ChevronDown size={16}/></summary>
              <input aria-label="Meeting point name" value={stop} onChange={e=>setStop(e.target.value)} placeholder="Stop name or landmark" maxLength={60}/>
              {me.fix&&<label className="cv-row"><input type="checkbox" checked={pin} onChange={e=>setPin(e.target.checked)}/> Pin my current position</label>}
              <button disabled={!stop.trim()} onClick={()=>send({action:"stop",name:stop,pin:pin&&!!me.fix})}>Set next stop</button>
              {board.stop&&<button onClick={()=>send({action:"stop"})}>Clear stop</button>}
            </details></>}
          <button className="cv-link cv-danger" disabled={busy} onClick={finish}>{owner?"End convoy":"Leave convoy"}</button>
        </>}
      </section>
    </div>
  </main>;
}
