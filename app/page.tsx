"use client";

import { useEffect, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { BookingDemo } from "@/components/booking-demo";
import { workspace } from "@/components/sidebar-links";

const TripMap = dynamic(() => import("@/components/trip-map").then((module) => module.TripMap), {
  ssr: false,
  loading: () => <div className="trip-map-loading">Loading OpenStreetMap…</div>,
});

const RushHour = dynamic(() => import("@/components/rush-hour"), {
  ssr: false,
  loading: () => <div className="demo-map-loading">Loading Delhi road network…</div>,
});

const TrackingWorkspace = dynamic(() => import("@/components/tracking-workspace"), {
  loading: () => <div className="demo-map-loading">Opening workspace…</div>,
});

function subscribe(onChange:()=>void) {
  window.addEventListener("hashchange",onChange);
  window.addEventListener("popstate",onChange);
  return ()=>{
    window.removeEventListener("hashchange",onChange);
    window.removeEventListener("popstate",onChange);
  };
}

// Resolve the hash before requesting location. Existing tracking bookmarks,
// shared trip fragments and payment return URLs must keep their own behavior.
function section() {
  const id=location.hash.slice(1);
  if (id.startsWith("rush/")) return id;
  if (id==="overview") return "live";
  if (id==="driver" || id==="fleet") return id;
  return workspace.find(item=>item.id===id)?.id??"ride";
}

export default function Home() {
  const active=useSyncExternalStore(subscribe,section,()=>null);
  useEffect(()=>{
    if (active==="ride" && location.href.endsWith("#")) {
      history.replaceState(history.state,"",location.pathname+location.search);
    }
  },[active]);
  if (!active) return <div className="demo-map-loading">Opening X1 Kashmir…</div>;
  const demo = active==="ride" || active==="driver" || active==="fleet";
  const rush=active==="rush" || active.startsWith("rush/");
  return (
    <BookingDemo section={demo?"ride":rush?"rush":active} roleTab={active==="driver" || active==="fleet"?active:"passenger"}>
      {rush ? <RushHour key={active} room={active}/> : active==="live" ? (
        <section className="dashboard-content live-view" aria-label="Live tracking">
          <div className="panel-grid live-map-view">
            <div className="live-map-card"><TripMap/></div>
          </div>
        </section>
      ) : !demo && <TrackingWorkspace activeSection={active}/>}
    </BookingDemo>
  );
}
