"use client";

import { useEffect } from "react";

export default function LegacyDemo() {
  useEffect(()=>{
    // Keep private fragments in the browser, including pre-migration invite links.
    location.replace("/"+location.search+location.hash);
  },[]);
  return <div className="demo-map-loading">Opening ride demo…</div>;
}
