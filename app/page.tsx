"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Activity, ArrowRight, BookOpen, Boxes,
  CircleHelp, Code2, Database, ExternalLink,
  Gauge, Layers3, MapPinned, Network, Pause, Play,
  ShieldCheck, Signal, Siren, Zap, Menu, X, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { showToast } from "@/components/ui/toast";

const TripMap = dynamic(() => import("@/components/trip-map").then((module) => module.TripMap), {
  ssr: false,
  loading: () => <div className="trip-map-loading">Loading OpenStreetMap…</div>,
});

type Scenario = "normal" | "gap" | "reorder" | "slow" | "duplicate" | "delay" | "disconnect" | "burst";
type StreamEvent = { id: number; name: string; detail: string; time: string; timestamp?: string; type: "ok" | "warn" | "error" };
type MetricPoint = { second: string; freshness: number };

const navItems = [
  { id: "live", label: "Live tracking", icon: MapPinned },
  { id: "capacity", label: "Capacity lab", icon: Activity },
  { id: "architecture", label: "Architecture", icon: Network },
  { id: "research", label: "Industry notes", icon: BookOpen },
];

const initialEvents: StreamEvent[] = [
  { id: 1, name: "simulation.ready", detail: "30 synthetic vehicle streams · browser model", time: "now", timestamp: "demo start", type: "ok" },
  { id: 2, name: "route.cache.loaded", detail: "30 OSRM road geometries · Delhi bounds validated", time: "now", timestamp: "demo start", type: "ok" },
  { id: 3, name: "api.status", detail: "Go SSE service is separate from this client simulation", time: "info", timestamp: "demo start", type: "warn" },
];

function initialSeries(): MetricPoint[] {
  return Array.from({ length: 24 }, (_, index) => ({
    second: `${index - 23}s`,
    freshness: 190 + Math.round(Math.cos(index * 0.83) * 35 + (index % 4) * 8),
  }));
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

export default function Dashboard() {
  const [activeSection, setActiveSection] = useState("live");
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [running, setRunning] = useState(true);
  const tickRef = useRef(0);
  const lastNotifiedEventRef = useRef<string | null>(null);
  const [series, setSeries] = useState<MetricPoint[]>(initialSeries);
  const [events, setEvents] = useState(initialEvents);
  const [selectedEventId, setSelectedEventId] = useState(1);
  const [trips, setTrips] = useState(1_000_000);
  const [updateInterval, setUpdateInterval] = useState(5);
  const [subscribers, setSubscribers] = useState(1);
  const [payloadBytes, setPayloadBytes] = useState(512);
  const [storedBytes, setStoredBytes] = useState(768);

  useEffect(() => {
    const hash = () => {
      const section = window.location.hash.slice(1);
      const validSection = navItems.some((item) => item.id === section);
      const nextSection = !section || section === "overview" || !validSection ? "live" : section;
      if (section !== nextSection) history.replaceState(null, "", `#${nextSection}`);
      setActiveSection(nextSection);
    };
    hash();
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(activeSection)?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeSection]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const nextTick = tickRef.current + 1;
      tickRef.current = nextTick;
      const cycle = nextTick % 24;
      const gap = scenario === "gap" && cycle >= 6 && cycle <= 9;
      const disconnected = scenario === "disconnect" && cycle >= 6 && cycle <= 10;
      const reordered = scenario === "reorder" && cycle % 8 === 4;
      const duplicate = scenario === "duplicate" && cycle % 6 === 2;
      const slow = scenario === "slow" && cycle % 6 >= 3;
      const delayed = scenario === "delay" && cycle % 8 >= 4;
      const burst = scenario === "burst" && cycle % 12 <= 2;
      const freshness = gap || disconnected ? 2200 + ((nextTick * 91) % 1400) : slow || delayed ? 800 + ((nextTick * 73) % 640) : 120 + ((nextTick * 29) % 190);
      const point = { second: "now", freshness };
      setSeries((previous) => [...previous.slice(1), point]);
      const eventId = 1_000 + nextTick;
      const nextEvent: StreamEvent = gap || disconnected
        ? { id: eventId, name: disconnected ? "vehicle.disconnected" : "location.timeout", detail: "last accepted fix ages · synthetic failure scenario", time: "now", type: "warn" }
        : reordered
          ? { id: eventId, name: "location.rejected", detail: `sequence ${String(nextTick).padStart(4, "0")} · stale watermark · synthetic`, time: "now", type: "error" }
          : duplicate
            ? { id: eventId, name: "location.duplicate", detail: "same event ID observed twice · idempotency scenario · synthetic", time: "now", type: "warn" }
            : slow
              ? { id: eventId, name: "subscriber.coalesced", detail: "slow consumer scenario · newest point retained · synthetic", time: "now", type: "warn" }
              : delayed
                ? { id: eventId, name: "location.delayed", detail: "network delay scenario · stale age increased · synthetic", time: "now", type: "warn" }
                : burst
                  ? { id: eventId, name: "location.burst", detail: "client-side event burst · synthetic · not a load test", time: "now", type: "warn" }
                  : { id: eventId, name: "location.delivered", detail: `seq ${String(nextTick).padStart(4, "0")} · browser simulation stage only`, time: "now", type: "ok" };
      setEvents((previous) => [{ ...nextEvent, timestamp: new Date().toISOString() }, ...previous].slice(0, 4));
      if (nextEvent.type === "ok") {
        lastNotifiedEventRef.current = null;
      } else if (lastNotifiedEventRef.current !== nextEvent.name) {
        lastNotifiedEventRef.current = nextEvent.name;
        showToast(nextEvent.type === "error" ? "error" : "warning", `${nextEvent.name} · synthetic`, nextEvent.detail, 5000);
      }
    }, 1100);
    return () => window.clearInterval(timer);
  }, [running, scenario]);
  const requestRate = trips / Math.max(1, updateInterval);
  const streams = trips * subscribers;
  const dailyEvents = requestRate * 86_400;
  const fanoutDeliveries = requestRate * subscribers;
  const rawIngestMBps = requestRate * payloadBytes / 1_000_000;
  const rawFanoutMBps = fanoutDeliveries * payloadBytes / 1_000_000;
  const rawStorageGB = dailyEvents * storedBytes / 1_000_000_000;
  const gateways = Math.ceil(streams / (25_000 * 0.7));
  const partitions = Math.ceil(requestRate / (10_000 * 0.7));
  const scaleScenarios = [30, 1_000, 10_000, 100_000, 1_000_000].map((vehicles) => ({ vehicles, ingress: vehicles / updateInterval, fanout: vehicles / updateInterval * subscribers, daily: vehicles / updateInterval * 86_400 }));
  const planningCurve = useMemo(() => [0.1, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const load = Math.round(trips * ratio);
    return {
      label: `${Math.round(ratio * 100)}%`,
      ingress: Math.round((load / Math.max(1, updateInterval)) / 1000),
      streams: Math.round((load * subscribers) / 1000),
    };
  }), [trips, updateInterval, subscribers]);
  const inspectedEvent = events.find((event) => event.id === selectedEventId) ?? events[0];

  function goTo(id: string) {
    setActiveSection(id);
    setMobileMenuOpen(false);
    history.replaceState(null, "", `#${id}`);
  }

  return (
    <div className={`dashboard ${sidebarExpanded ? "sidebar-expanded" : "sidebar-collapsed"} ${mobileMenuOpen ? "mobile-menu-open" : ""}`} id="workspace">
      <aside className="sidebar" aria-label="Primary navigation">
        <button className="sidebar-toggle" aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"} aria-expanded={sidebarExpanded} onClick={() => setSidebarExpanded((value) => !value)}>{sidebarExpanded ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}</button>
        <a className="brand" href="#live" onClick={(event) => { event.preventDefault(); goTo("live"); }}>
          <span className="brand-mark">X</span><span className="brand-copy"><span className="brand-name">X1 Kashmir</span><span className="brand-caption">Tracking lab</span></span>
        </a>
        <div className="nav-label">Workspace</div>
        <nav className="side-nav">
          {navItems.map(({ id, label, icon: Icon }) => (
            <a key={id} className={`side-link ${activeSection === id ? "active" : ""}`} href={`#${id}`} onClick={(event) => { event.preventDefault(); goTo(id); }}>
              <Icon aria-hidden="true" /><span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="nav-label">Project</div>
        <nav className="side-nav">
          <a className="side-link" href="https://github.com/0xMudit/x1-realtime-tracking/issues" target="_blank" rel="noreferrer"><CircleHelp aria-hidden="true" /><span>Open stories</span></a>
          <a className="side-link" href="https://github.com/0xMudit/x1-realtime-tracking" target="_blank" rel="noreferrer"><Code2 aria-hidden="true" /><span>Source code</span></a>
        </nav>
        <div className="sidebar-bottom"><Badge variant="success"><span className="status-dot" /> Synthetic environment</Badge><p>No real driver locations or customer data are used in this demo.</p></div>
      </aside>
      {mobileMenuOpen && <button className="mobile-nav-backdrop" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />}

      <div className="main-shell">
        <Button className="mobile-menu-toggle" variant="outline" size="icon" aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((value) => !value)}>{mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}</Button>

        <main className={`dashboard-content ${activeSection === "live" ? "live-view" : ""}`}>

          <section className="panel-grid live-map-view" id="live" style={{ display: activeSection === "live" ? "grid" : "none" }}>
            <span className="map-anchor" id="live-map" aria-hidden="true" />
            <Card className="panel-card live-map-card">
              <TripMap />
            </Card>
          </section>

          <section className="side-stack observability-panels" id="monitoring-panels" style={{ display: activeSection === "live" ? "grid" : "none" }}>
              <Card className="panel-card">
                <div className="panel-heading"><div><h2>Failure scenario · synthetic</h2><p>Browser-side model only · these controls do not inject faults into the Go API</p></div><Siren size={17} color="#777" /></div>
                <div className="scenario-controls">
                  <Select value={scenario} onValueChange={(value) => { setScenario(value as Scenario); lastNotifiedEventRef.current = null; showToast("info", "Failure scenario selected", `${value} · browser-side synthetic model`); }}>
                    <SelectTrigger aria-label="Choose a tracking failure scenario" className="scenario-select"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="normal">Normal GPS updates</SelectItem><SelectItem value="gap">Network gap</SelectItem><SelectItem value="delay">Network delay · simulated age</SelectItem><SelectItem value="duplicate">Duplicate event</SelectItem><SelectItem value="reorder">Out-of-order event</SelectItem><SelectItem value="disconnect">Vehicle disconnect</SelectItem><SelectItem value="slow">Slow subscriber</SelectItem><SelectItem value="burst">Traffic burst · UI only</SelectItem></SelectContent>
                  </Select>
                  <Button variant="secondary" size="icon" aria-label={running ? "Pause simulation" : "Resume simulation"} onClick={() => setRunning((value) => { showToast("info", value ? "Simulation paused" : "Simulation resumed", "Browser-side observability model"); return !value; })}>{running ? <Pause size={15} /> : <Play size={15} />}</Button>
                </div>
                <div className="event-list" aria-live="polite" aria-label="Recent simulated system events">
                  {events.map((event) => <button className={`event-row ${selectedEventId === event.id ? "selected" : ""}`} key={event.id} onClick={() => setSelectedEventId(event.id)} aria-pressed={selectedEventId === event.id}><span className={`event-indicator ${event.type === "ok" ? "" : event.type}`} /><span className="event-copy"><span className="event-name">{event.name}</span><span className="event-detail">{event.detail}</span></span><span className="event-time">{event.time}</span></button>)}
                </div>
                {inspectedEvent && <div className="event-lifecycle"><div className="event-lifecycle-heading"><strong>Event lifecycle inspector</strong><Badge variant="outline">SYNTHETIC</Badge></div><code>{inspectedEvent.name} · #{inspectedEvent.id}</code><small>Generated at {inspectedEvent.timestamp}</small><div className="lifecycle-steps"><span className="done">GPS simulation</span><span>HTTP ingest · not connected</span><span>validation · not run</span><span>ordering · not run</span><span>latest state · not written</span><span>Pub/Sub · not published</span><span>SSE · separate Go demo</span><span className="done">browser map model</span></div></div>}
              </Card>
              <Card className="chart-card panel-card">
                <div className="panel-heading" style={{ padding: "0 0 8px" }}><div><h2>Synthetic freshness scenario</h2><p>Client-side scenario value · not backend telemetry</p></div><Badge variant="outline"><Activity size={12} /> SYNTHETIC</Badge></div>
                <div className="chart-wrap" style={{ height: 128 }}><ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ top: 8, right: 4, bottom: 0, left: -16 }}><defs><linearGradient id="freshnessFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#06c167" stopOpacity={0.19} /><stop offset="95%" stopColor="#06c167" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#303030" vertical={false} /><XAxis dataKey="second" tick={{ fontSize: 8, fill: "#969696" }} axisLine={false} tickLine={false} interval={5} /><YAxis tick={{ fontSize: 8, fill: "#969696" }} axisLine={false} tickLine={false} width={36} /><Tooltip contentStyle={{ background: "#1b1b1b", color: "#f5f5f5", borderRadius: 9, borderColor: "#383838", fontSize: 10 }} /><Area type="monotone" dataKey="freshness" stroke="#06c167" strokeWidth={2} fill="url(#freshnessFill)" isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
                <div className="chart-caption"><span>0 ms</span><span>Freshness age · synthetic</span><span>3,000 ms</span></div>
              </Card>
          </section>

          <section className="section-block" id="capacity" style={{ display: activeSection === "capacity" ? "block" : "none" }}>
            <div className="section-heading"><div><div className="eyebrow"><Gauge size={13} /> Capacity lab · scenario model</div><h2>What would one million streams require?</h2><a href="https://github.com/0xMudit/x1-realtime-tracking/blob/main/docs/architecture/CAPACITY_AND_SCALE.md" target="_blank" rel="noreferrer" className="capacity-doc-link">Open the assumptions and architecture notes <ArrowRight size={13} /></a></div><p>Change the workload and see the implied ingress, egress, and fleet size. These are planning assumptions, not measured production capacity.</p></div>
            <div className="capacity-layout">
              <Card className="panel-card">
                <div className="panel-heading"><div><h2>Workload assumptions</h2><p>Model active trips and the customer fanout ratio</p></div><Badge variant="outline"><Code2 size={12} /> Editable</Badge></div>
                <div className="capacity-controls">
                  <label><span className="field-label">Active trips / drivers</span><Input className="field-input" type="number" min={1} max={2000000} step={10000} value={trips} onChange={(event) => setTrips(Math.max(1, Math.min(2_000_000, Number(event.target.value) || 1)))} /></label>
                  <label><span className="field-label">Location interval · seconds</span><Input className="field-input" type="number" min={1} max={60} value={updateInterval} onChange={(event) => setUpdateInterval(Math.max(1, Math.min(60, Number(event.target.value) || 1)))} /></label>
                  <label><span className="field-label">Subscribers per trip</span><Input className="field-input" type="number" min={0} max={10} value={subscribers} onChange={(event) => setSubscribers(Math.max(0, Math.min(10, Number(event.target.value) || 0)))} /></label>
                  <label><span className="field-label">Event payload · bytes</span><Input className="field-input" type="number" min={64} max={65536} step={64} value={payloadBytes} onChange={(event) => setPayloadBytes(Math.max(64, Math.min(65536, Number(event.target.value) || 64)))} /></label>
                  <label><span className="field-label">Stored event · bytes</span><Input className="field-input" type="number" min={64} max={65536} step={64} value={storedBytes} onChange={(event) => setStoredBytes(Math.max(64, Math.min(65536, Number(event.target.value) || 64)))} /></label>
                </div>
                <div className="capacity-kpis">
                  <div className="capacity-kpi"><span>Persistent customer streams</span><strong>{formatNumber(streams)}</strong></div>
                  <div className="capacity-kpi"><span>Ingest requests / second</span><strong>{formatNumber(requestRate)}</strong></div>
                  <div className="capacity-kpi"><span>Raw ingest payload / second</span><strong>{formatNumber(rawIngestMBps)} MB</strong></div>
                  <div className="capacity-kpi"><span>Raw fanout payload / second</span><strong>{formatNumber(rawFanoutMBps)} MB</strong></div>
                  <div className="capacity-kpi"><span>Fanout deliveries / second</span><strong>{formatNumber(fanoutDeliveries)}</strong></div>
                  <div className="capacity-kpi"><span>Events / day</span><strong>{formatNumber(dailyEvents)}</strong></div>
                  <div className="capacity-kpi"><span>Raw storage / day</span><strong>{formatNumber(rawStorageGB)} GB</strong></div>
                </div>
                <div className="assumption-note"><strong>ILLUSTRATIVE:</strong> ingress = vehicles ÷ interval; daily events = ingress × 86,400; fanout = ingress × interested subscribers; raw storage = daily events × stored bytes. Gateway and partition guardrails below are planning assumptions, not benchmark results.</div>
              </Card>
              <Card className="chart-card panel-card">
                <div className="panel-heading" style={{ padding: "0 0 8px" }}><div><h2>Traffic grows with active trips</h2><p>At the selected update interval</p></div><Badge variant="warning">MODEL</Badge></div>
                <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={planningCurve} margin={{ top: 10, right: 9, bottom: 0, left: -10 }}><defs><linearGradient id="ingestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#eee" stopOpacity={0.15} /><stop offset="95%" stopColor="#eee" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#303030" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 9, fill: "#969696" }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 9, fill: "#969696" }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: "#1b1b1b", color: "#f5f5f5", borderRadius: 9, borderColor: "#383838", fontSize: 10 }} /><Area type="monotone" dataKey="ingress" name="Ingest · k req/s" stroke="#eee" strokeWidth={2} fill="url(#ingestFill)" isAnimationActive={false} /><Area type="monotone" dataKey="streams" name="Streams · k" stroke="#06c167" strokeWidth={2} fill="transparent" isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
                <div className="capacity-kpis"><div className="capacity-kpi"><span>Gateway replicas @ planning limit</span><strong>{formatNumber(gateways)}</strong></div><div className="capacity-kpi"><span>Partitions @ planning limit</span><strong>{formatNumber(partitions)}</strong></div></div>
              </Card>
            </div>
            <Card className="panel-card capacity-scenario-card">
              <div className="panel-heading"><div><h2>Reference fleet sizes · ILLUSTRATIVE</h2><p>Same selected update interval and subscriber fanout assumptions · arithmetic only</p></div><Badge variant="warning">NO CAPACITY CLAIM</Badge></div>
              <div className="capacity-scenario-scroll"><table className="capacity-scenario-table"><thead><tr><th>Vehicles</th><th>Ingress events / s</th><th>Fanout deliveries / s</th><th>Events / day</th></tr></thead><tbody>{scaleScenarios.map((scenarioRow) => <tr key={scenarioRow.vehicles}><td>{formatNumber(scenarioRow.vehicles)}</td><td>{formatNumber(scenarioRow.ingress)}</td><td>{formatNumber(scenarioRow.fanout)}</td><td>{formatNumber(scenarioRow.daily)}</td></tr>)}</tbody></table></div>
            </Card>
          </section>

          <section className="section-block" id="architecture" style={{ display: activeSection === "architecture" ? "block" : "none" }}>
            <div className="section-heading"><div><div className="eyebrow"><Layers3 size={13} /> Architecture · proposed evolution</div><h2>Separate the freshness path from the history path.</h2></div><p>The current Go prototype is a single process. This is the path X1 would implement and benchmark before making scale claims.</p></div>
            <div className="architecture-flow">
              {[
                { icon: Signal, title: "Driver app", copy: "Batched GPS fixes, device session, monotonically increasing sequence." },
                { icon: ShieldCheck, title: "Ingest edge", copy: "Authenticate trip access, validate, rate limit, deduplicate retries." },
                { icon: Boxes, title: "Partitioned log", copy: "Kafka key = trip_id; replayable events, lag monitoring, bounded retries." },
                { icon: Zap, title: "Stream processor", copy: "Fence old sessions, apply sequence watermark, emit latest useful state." },
                { icon: Database, title: "Current state", copy: "Redis snapshot + TTL; async durable history to PostgreSQL / lake." },
              ].map(({ icon: Icon, title, copy }) => <Card className="flow-step" key={title}><div className="flow-icon"><Icon size={16} /></div><h3>{title}</h3><p>{copy}</p></Card>)}
            </div>
            <Card className="panel-card" style={{ marginTop: 12 }}>
              <div className="panel-heading"><div><h2>Fanout is its own scaling problem</h2><p>One driver&apos;s accepted update can reach many customer sessions.</p></div><Badge variant="outline"><Network size={12} /> Independent tier</Badge></div>
              <div className="insight-grid" style={{ padding: "0 20px 20px" }}>
                <div className="capacity-kpi"><span>Gateway connection budget</span><strong>Bounded per client</strong><p>Isolate slow readers, coalesce intermediate map positions, and resnapshot after reconnect.</p></div>
                <div className="capacity-kpi"><span>Operational state</span><strong>Newest useful fix</strong><p>Keep current trip snapshots optimized for freshness, not heavy historical queries.</p></div>
                <div className="capacity-kpi"><span>Durable history</span><strong>Replayable record</strong><p>Write history asynchronously with an explicit retention and privacy policy.</p></div>
              </div>
            </Card>
          </section>

          <section className="section-block" id="research" style={{ display: activeSection === "research" ? "block" : "none" }}>
            <div className="section-heading"><div><div className="eyebrow"><BookOpen size={13} /> Public engineering notes</div><h2>Borrow principles. Verify the details.</h2></div><p>Company write-ups reveal useful patterns, but rarely the complete live-tracking implementation. X1 labels what is public, inferred, and still to be measured.</p></div>
            <Tabs defaultValue="uber" className="industry-tabs">
              <TabsList><TabsTrigger value="uber">Uber</TabsTrigger><TabsTrigger value="ola">Ola</TabsTrigger><TabsTrigger value="delivery">Delivery platforms</TabsTrigger></TabsList>
              <TabsContent value="uber"><div className="insight-grid">
                <Card className="insight-card"><Badge variant="outline">STREAMING</Badge><h3>Separate transport, processing, and serving.</h3><p>Uber’s public real-time data paper describes layers with different freshness and completeness needs. X1 applies this by keeping the map’s current-state path distinct from replayable analytics history.</p><a href="https://arxiv.org/abs/2104.00087" target="_blank" rel="noreferrer">Read the paper <ExternalLink size={12} /></a></Card>
                <Card className="insight-card"><Badge variant="outline">GEO INDEX</Badge><h3>Use H3 for spatial aggregation, not message delivery.</h3><p>H3 gives a hierarchical global cell index useful for grouping and neighborhood queries. It does not replace per-trip ordering, a broker key, or subscriber fanout.</p><a href="https://www.uber.com/in/en/blog/h3/" target="_blank" rel="noreferrer">Read about H3 <ExternalLink size={12} /></a></Card>
                <Card className="insight-card"><Badge variant="outline">RECOVERY</Badge><h3>Design Kafka recovery and replay deliberately.</h3><p>Uber has published multi-region Kafka disaster-recovery strategies and stream-processing lessons. X1’s proposed path calls for replay, lag visibility, and explicit failover before multi-region claims.</p><a href="https://www.uber.com/ca/en/blog/kafka/" target="_blank" rel="noreferrer">Read the recovery article <ExternalLink size={12} /></a></Card>
              </div></TabsContent>
              <TabsContent value="ola"><div className="insight-grid">
                <Card className="insight-card"><Badge variant="outline">MAP PLATFORM</Badge><h3>Location is both an online and an offline data problem.</h3><p>Ola’s public Maps overview describes crowd-sourced, anonymized vehicle pings feeding map data and a broader mapping platform. X1 separates user-facing trip freshness from aggregated geo analytics.</p><a href="https://blog.olakrutrim.com/navigating-india-journey-of-ola-map/" target="_blank" rel="noreferrer">Read Ola Maps’ overview <ExternalLink size={12} /></a></Card>
                <Card className="insight-card"><Badge variant="outline">CLIENT UX</Badge><h3>A moving map needs careful rendering and network behavior.</h3><p>Ola’s public web tracking write-up discusses map updates and marker rendering. X1 models network gaps and stale positions instead of treating animation as proof of backend freshness.</p><a href="https://medium.com/%40TechAtOla/high-performant-real-time-tracking-on-web-using-google-map-1fd0f575c1b4" target="_blank" rel="noreferrer">Read the client-side case study <ExternalLink size={12} /></a></Card>
                <Card className="insight-card"><Badge variant="warning">X1 BOUNDARY</Badge><h3>These disclosures are not Uber/Ola tracking SLAs.</h3><p>Public mapping and analytics articles do not reveal proprietary ride-stream contracts, capacity limits, or internal topology. X1 uses them as design evidence, not as an architecture template.</p><a href="https://blog.olakrutrim.com/navigating-india-journey-of-ola-map/" target="_blank" rel="noreferrer">Source boundary <ExternalLink size={12} /></a></Card>
              </div></TabsContent>
              <TabsContent value="delivery"><div className="insight-grid">
                <Card className="insight-card"><Badge variant="outline">DELIVERY DOMAIN</Badge><h3>Order state, courier location, and ETA evolve separately.</h3><p>Quick-commerce systems combine order lifecycle, dark-store fulfillment, courier assignment, and customer updates. X1 models location freshness independently from order progress so one stream cannot imply the other.</p><a href="https://www.zomato.com/investor-relations/" target="_blank" rel="noreferrer">Zomato / Blinkit investor information <ExternalLink size={12} /></a></Card>
                <Card className="insight-card"><Badge variant="outline">SPATIAL QUERIES</Badge><h3>Cell-based aggregation can support locality questions.</h3><p>Uber’s public “Orders Near You” work uses H3 for geospatial aggregation. This illustrates a possible analytics primitive; it does not establish Blinkit’s internal implementation.</p><a href="https://www.uber.com/us/en/blog/orders-near-you/" target="_blank" rel="noreferrer">Read the public case study <ExternalLink size={12} /></a></Card>
                <Card className="insight-card"><Badge variant="warning">RESEARCH GAP</Badge><h3>Do not invent Blinkit’s private architecture.</h3><p>We have not found a reliable public engineering disclosure that specifies Blinkit’s real-time courier tracking stack. X1 documents general delivery constraints and keeps company-specific claims bounded to public sources.</p><a href="https://www.zomato.com/investor-relations/" target="_blank" rel="noreferrer">Public company material <ExternalLink size={12} /></a></Card>
              </div></TabsContent>
            </Tabs>
          </section>

          <section className="section-block" id="guarantees" style={{ display: activeSection === "architecture" ? "block" : "none" }}>
            <div className="section-heading"><div><div className="eyebrow"><ShieldCheck size={13} /> What X1 addresses</div><h2>Make the failure mode visible.</h2></div><p>These are engineering properties to implement and verify—not claims that a single-process demo has solved them at production scale.</p></div>
            <div className="insight-grid">
              <Card className="insight-card"><Badge variant="outline">01 · ORDER</Badge><h3>Retries and reordered packets</h3><p>Stable event identity plus a session-scoped sequence watermark gives duplicate and stale fixes explicit outcomes.</p></Card>
              <Card className="insight-card"><Badge variant="outline">02 · FRESHNESS</Badge><h3>Clock skew and missing fixes</h3><p>Keep device observation time separate from server receive time. Age the last good point and surface uncertainty.</p></Card>
              <Card className="insight-card"><Badge variant="outline">03 · BACKPRESSURE</Badge><h3>Slow customer connections</h3><p>Bound per-subscriber buffers, coalesce obsolete intermediate points, measure lag, and recover via snapshot.</p></Card>
              <Card className="insight-card"><Badge variant="outline">04 · FANOUT</Badge><h3>One producer, many readers</h3><p>Scale ingest workers and connection gateways independently. Connection count and event throughput are different axes.</p></Card>
              <Card className="insight-card"><Badge variant="outline">05 · GEO</Badge><h3>City and neighborhood queries</h3><p>Evaluate H3 for aggregation and locality. Keep trip-specific event ordering keyed by trip, not by a spatial cell.</p></Card>
              <Card className="insight-card"><Badge variant="outline">06 · RECOVERY</Badge><h3>Broker lag and regional failure</h3><p>Plan replay, bounded retries, poison-event handling, lag alerts, and tested recovery before adding availability claims.</p></Card>
            </div>
          </section>

          <footer className="footer" style={{ display: activeSection === "research" ? "flex" : "none" }}><span>© 2026 X1 Kashmir · synthetic data only</span><div className="footer-links"><a href="https://github.com/0xMudit/x1-realtime-tracking/blob/main/docs/RESEARCH_AND_DESIGN.md" target="_blank" rel="noreferrer">Research brief</a><a href="https://github.com/0xMudit/x1-realtime-tracking/issues" target="_blank" rel="noreferrer">Roadmap</a><a href="https://github.com/0xMudit/x1-realtime-tracking/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer">Contributing</a><a href="https://github.com/0xMudit/x1-realtime-tracking" target="_blank" rel="noreferrer">GitHub</a></div></footer>
        </main>
      </div>
    </div>
  );
}
