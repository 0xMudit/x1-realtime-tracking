"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { legEnd, type Plan, type Snapshot } from "@/shared/journey";

type Session = {id: string; token: string};
type Receipt = { id: string; destination: string; fare: number; time: number; status?:string; rating?: number };
const currentKey = "x1.current";
const historyKey = "x1.receipts";
export const closed = (trip: Snapshot) => ["cancelled","unmatched","complete"].includes(trip.stage);
const errorText = (e: unknown) => e instanceof Error ? e.message : "Trip unavailable";

export function currentAccount() {
  try {
    const value=JSON.parse(sessionStorage.getItem("x1.wallet")||"null");
    if (value && value.expires>Date.now()) return value as {address:string;session:string};
  } catch { /* Guest mode */ }
  return null;
}

async function send(body: object, session?: Session) {
  const account=currentAccount();
  const response = await fetch("/api/journeys", {
    method: "POST", headers: { "Content-Type": "application/json", ...(account && {"x-x1-session":account.session}), ...(session && {Authorization: "Bearer " + session.token}) },
    body: JSON.stringify({ ...body, ...(session && {id:session.id}) }), signal: AbortSignal.timeout(18000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Ride request failed");
  return data as Snapshot & {token?: string;redirect?:string};
}

export function useJourney() {
  const session = useRef<Session | null>(null);
  const latest = useRef(0);
  const [trip,setTrip] = useState<Snapshot | null>(null);
  const [ready,setReady] = useState(false);
  const [notice,setNotice] = useState("");
  const [offset,setOffset] = useState(0);
  const [history,setHistory] = useState<Receipt[]>([]);

  const remember = useCallback((value: Session | null) => {
    session.current = value;
    latest.current = 0;
    try {
      if (value) sessionStorage.setItem(currentKey,value.id+"."+value.token);
      else sessionStorage.removeItem(currentKey);
    } catch { /* The tab can still operate without storage. */ }
  },[]);

  const update = useCallback((data: Snapshot) => {
    if (data.id !== session.current?.id || data.serverTime < latest.current) return;
    latest.current = data.serverTime;
    setOffset(data.serverTime-Date.now());
    setTrip(old => old && (old.revision > data.revision || (old.revision === data.revision && old.stage === data.stage && old.candidate.id === data.candidate.id)) ? old : data);
    if (data.access === "owner" && data.stage === "complete") {
      const receipt = { id:data.id, destination:data.destination.name, fare:data.fare, time:data.since, status:data.payment?.status, rating:data.rating };
      setHistory(old => [receipt,...old.filter(r => r.id !== data.id)].slice(0,20));
    }
    if (data.warning) setNotice(data.warning);
  },[]);

  useEffect(() => {
    let active = true;
    async function restore() {
      const fragment = location.hash.slice(1);
      const invite = /^[a-f0-9-]{36}\.[a-f0-9]{48}$/.test(fragment);
      let value = invite ? fragment : "";
      function clearLink() {
        if (location.hash.slice(1) === fragment && (invite || location.search.includes("payment=return"))) {
          window.history.replaceState(window.history.state,"",location.pathname+(invite ? "" : location.hash));
        }
      }
      try {
        const receipts = JSON.parse(localStorage.getItem(historyKey) || "[]");
        if (Array.isArray(receipts)) setHistory(receipts);
        if (!value) value = sessionStorage.getItem(currentKey) || "";
      } catch { /* Storage is optional. */ }
      if (/^[a-f0-9-]{36}\.[a-f0-9]{48}$/.test(value)) {
        const [id,token] = value.split(".");
        const link = {id,token};
        try {
          let data = await send({action:"read"},link);
          if (data.paymentPending && new URLSearchParams(location.search).get("payment")==="return") {
            try { data=await send({action:"reconcile",revision:data.revision,candidate:data.candidate.id},link); }
            catch { if (active) setNotice("Check payment status to refresh the receipt."); }
          }
          if (active) {
            remember(link);
            update(data);
            clearLink();
          }
        } catch (e) {
          if (active) {
            setNotice(errorText(e));
            if (/expired|Invalid trip/.test(errorText(e))) {
              remember(null);
              clearLink();
            }
          }
        }
      }
      if (active) setReady(true);
    }
    void restore();
    return () => { active = false; };
  },[remember,update]);

  useEffect(() => {
    if (ready) try { localStorage.setItem(historyKey,JSON.stringify(history)); } catch { /* private mode */ }
  },[ready,history]);

  useEffect(() => {
    if (!trip || closed(trip)) return;
    let active = true;
    let timer: number;
    let syncing=false;
    const deadline=trip.kind==="cab" && (trip.stage==="assigned" || trip.stage==="ride") ? legEnd(trip) : null;
    function schedule(delay:number,serverTime:number){
      const left=deadline===null ? 0 : deadline-serverTime;
      timer=window.setTimeout(sync,left>0?Math.min(delay,left+15):delay);
    }
    async function sync() {
      if(syncing || !active || document.hidden) return;
      window.clearTimeout(timer);
      syncing=true;
      let serverTime=0;
      const auth = session.current;
      if (!auth || !active) return;
      if (!document.hidden) {
        try {
          const data = await send({action:"read"},auth);
          serverTime=data.serverTime;
          if (active) {
            update(data);
            setNotice(n => n.startsWith("Reconnecting") ? "" : n);
          }
        } catch (e) { if (active) setNotice("Reconnecting · "+errorText(e)); }
      }
      syncing=false;
      if (active) schedule(trip?.stage === "scheduled" ? 8000 : 2200,serverTime);
    }
    schedule(1800,trip.serverTime);
    window.addEventListener("online",sync);
    document.addEventListener("visibilitychange",sync);
    return () => {
      active=false;
      window.clearTimeout(timer);
      window.removeEventListener("online",sync);
      document.removeEventListener("visibilitychange",sync);
    };
  },[trip,update]);

  async function create(plan: Plan) {
    const data = await send({action:"create",plan});
    remember({id:data.id,token:data.token!});
    update(data);
  }
  async function action(action: string, payload: object = {}) {
    if (!trip || !session.current) return;
    const data = await send({action,revision:trip.revision,candidate:trip.candidate.id,...payload},session.current);
    update(data);
    if (data.redirect && new URL(data.redirect).origin==="https://checkout.stripe.com") location.assign(data.redirect);
  }
  async function recover(id:string) {
    const data=await send({action:"recover",id:id.trim()});
    remember({id:data.id,token:data.token!});
    update(data);
  }
  function reset() {
    remember(null);
    setTrip(null);
    setNotice("");
    setOffset(0);
  }
  return { trip,ready,notice,setNotice,offset,history,clearHistory:()=>setHistory([]),create,action,reset,recover };
}
