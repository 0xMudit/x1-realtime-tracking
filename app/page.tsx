"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Boxes,
  Check, ChevronRight, CircleHelp, Code2, Database, ExternalLink,
  Gauge, Layers3, MapPinned, Network, Pause, Play, Radio,
  ShieldCheck, Signal, Siren, Zap,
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

type Scenario = "normal" | "gap" | "reorder" | "slow";
type StreamEvent = { id: number; name: string; detail: string; time: string; type: "ok" | "warn" | "error" };
type MetricPoint = { second: string; ingest: number; freshness: number };

const navItems = [
  { id: "overview", label: "Overview", icon: Gauge },
  { id: "live", label: "Live tracking", icon: MapPinned },
  { id: "capacity", label: "Capacity lab", icon: Activity },
  { id: "architecture", label: "Architecture", icon: Network },
  { id: "research", label: "Industry notes", icon: BookOpen },
];

const initialEvents: StreamEvent[] = [
  { id: 1, name: "location.accepted", detail: "trip_demo_01 · seq 0042 · 6.4 m accuracy", time: "now", type: "ok" },
  { id: 2, name: "snapshot.updated", detail: "latest state committed · fast path", time: "1s", type: "ok" },
  { id: 3, name: "subscriber.connected", detail: "rider stream · snapshot sent first", time: "2s", type: "ok" },
];

function initialSeries(): MetricPoint[] {
  return Array.from({ length: 24 }, (_, index) => ({
    second: `${index - 23}s`,
    ingest: 78 + Math.round(Math.sin(index * 1.31) * 13 + (index % 5) * 2),
    freshness: 190 + Math.round(Math.cos(index * 0.83) * 35 + (index % 4) * 8),
  }));
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

function MapPanel({ sequence, tick }: { sequence: number; tick: number }) {
  const points = [[92, 170], [132, 146], [168, 152], [210, 118], [247, 130], [282, 100], [329, 109], [364, 82], [408, 99], [451, 70], [493, 88], [534, 64]];
  const [x, y] = points[tick % points.length];
  return (
    <div className="map-wrap" aria-label="Simulated route map">
      <svg viewBox="0 0 620 250" role="img" aria-label="Synthetic driver route through a city grid">
        <rect width="620" height="250" fill="#202421" />
        <path d="M405 0h215v250H500c-30-25-13-54-38-78s-12-52-31-75-10-58-26-97z" fill="#1c2924" />
        <path d="M0 163c55-16 84 4 123-8s64-46 108-23 27 52 76 61 57 38 40 57H0z" fill="#202b22" />
        <path d="M-12 68c76 4 89 44 157 40s83-50 150-42 101 43 166 18 92-45 170-42" fill="none" stroke="#39413d" strokeWidth="17" />
        <path d="M-12 68c76 4 89 44 157 40s83-50 150-42 101 43 166 18 92-45 170-42" fill="none" stroke="#505651" strokeWidth="1.2" strokeDasharray="3 6" />
        <path d="M244-15c-15 50 15 79-1 124s-21 87 2 150M-5 207c73-19 108-20 165 0s98 9 144-25 75-19 122-2 94 9 142-20 67-45 98-39" fill="none" stroke="#353b37" strokeWidth="13" />
        <path d="M92 170 Q146 135 168 152 T247 130 T329 109 T408 99 T493 88 T534 64" fill="none" stroke="#06c167" strokeWidth="4" strokeLinecap="round" strokeDasharray="4 8" />
        <text x="45" y="48" fill="#777" fontSize="9" fontFamily="var(--font-sans)">PACIFIC HEIGHTS</text>
        <text x="259" y="69" fill="#777" fontSize="9" fontFamily="var(--font-sans)">NOB HILL</text>
        <text x="467" y="196" fill="#777" fontSize="9" fontFamily="var(--font-sans)">WATERFRONT</text>
        <circle cx="92" cy="170" r="5" fill="#f5f5f5" />
        <circle cx="534" cy="64" r="5" fill="#777" />
        <g className="map-dot" transform={`translate(${x} ${y})`}>
          <circle r="12" fill="#06c167" stroke="#fff" strokeWidth="4" />
          <circle r="2.5" fill="#111" />
        </g>
        <text x="18" y="229" fill="#b0b0b0" fontSize="9" fontFamily="var(--font-mono)">SYNTHETIC · FIX {String(sequence).padStart(4, "0")}</text>
      </svg>
      <div className="map-tag"><strong>Trip X1-2048</strong>San Francisco · simulated route</div>
      <div className="map-legend"><span />Driver position · synthetic</div>
    </div>
  );
}

export default function Dashboard() {
  const [activeSection, setActiveSection] = useState("overview");
  const [scenario, setScenario] = useState<Scenario>("normal");
  const [running, setRunning] = useState(true);
  const [tick, setTick] = useState(0);
  const [series, setSeries] = useState<MetricPoint[]>(initialSeries);
  const [events, setEvents] = useState(initialEvents);
  const [accepted, setAccepted] = useState(42);
  const [coalesced, setCoalesced] = useState(0);
  const [trips, setTrips] = useState(1_000_000);
  const [updateInterval, setUpdateInterval] = useState(5);
  const [subscribers, setSubscribers] = useState(1);

  useEffect(() => {
    const hash = () => setActiveSection(window.location.hash.slice(1) || "overview");
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 1100);
    return () => window.clearInterval(timer);
  }, [running]);

  useEffect(() => {
    if (tick === 0) return;
    const cycle = tick % 24;
    const gap = scenario === "gap" && cycle >= 6 && cycle <= 9;
    const reordered = scenario === "reorder" && cycle % 8 === 4;
    const slow = scenario === "slow" && cycle % 6 >= 3;
    const currentAccepted = !gap && !reordered;
    const latency = slow ? 760 + ((tick * 47) % 390) : 72 + ((tick * 19) % 58);
    const freshness = gap ? 2200 + ((tick * 91) % 1400) : slow ? 800 + ((tick * 73) % 640) : 120 + ((tick * 29) % 190);
    if (currentAccepted) setAccepted((value) => value + 1);
    if (slow) setCoalesced((value) => value + 1);
    const point = { second: "now", ingest: Math.max(1, 96 - (gap ? 72 : slow ? 22 : 0) + ((tick * 7) % 19)), freshness };
    setSeries((previous) => [...previous.slice(1), point]);
    const eventId = 1_000 + tick;
    const nextEvent: StreamEvent = gap
      ? { id: eventId, name: "location.timeout", detail: "network gap · last known point ages visibly", time: "now", type: "warn" }
      : reordered
        ? { id: eventId, name: "location.rejected", detail: `sequence ${String(accepted).padStart(4, "0")} · stale watermark`, time: "now", type: "error" }
        : slow
          ? { id: eventId, name: "subscriber.coalesced", detail: `slow reader · latest point kept · ${latency} ms`, time: "now", type: "warn" }
          : { id: eventId, name: "location.delivered", detail: `seq ${String(accepted + 1).padStart(4, "0")} · request → map ${latency} ms`, time: "now", type: "ok" };
    setEvents((previous) => [nextEvent, ...previous].slice(0, 4));
  }, [tick, scenario]);

  const gapNow = scenario === "gap" && tick % 24 >= 6 && tick % 24 <= 9;
  const slowNow = scenario === "slow" && tick % 6 >= 3;
  const requestRate = trips / Math.max(1, updateInterval);
  const streams = trips * subscribers;
  const rawIngestMBps = requestRate * 512 / 1_000_000;
  const rawFanoutMBps = rawIngestMBps * subscribers;
  const gateways = Math.ceil(streams / (25_000 * 0.7));
  const partitions = Math.ceil(requestRate / (10_000 * 0.7));
  const planningCurve = useMemo(() => [0.1, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const load = Math.round(trips * ratio);
    return {
      label: `${Math.round(ratio * 100)}%`,
      ingress: Math.round((load / Math.max(1, updateInterval)) / 1000),
      streams: Math.round((load * subscribers) / 1000),
    };
  }), [trips, updateInterval, subscribers]);

  function goTo(id: string) {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
  }

  return (
    <div className="dashboard" id="overview">
      <aside className="sidebar" aria-label="Primary navigation">
        <a className="brand" href="#overview" onClick={(event) => { event.preventDefault(); goTo("overview"); }}>
          <span className="brand-mark">X</span><span className="brand-copy"><span className="brand-name">X1 Systems</span><span className="brand-caption">Tracking lab</span></span>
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

      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={13} /><strong>{navItems.find((item) => item.id === activeSection)?.label ?? "Overview"}</strong></div>
          <div className="top-actions"><Badge variant="outline">X1 · SYSTEMS LAB</Badge><span className="top-status"><span className="status-dot" />SIMULATION {running ? "RUNNING" : "PAUSED"}</span><Button variant="outline" size="sm" asChild><a href="https://github.com/0xMudit/x1-realtime-tracking" target="_blank" rel="noreferrer"><Code2 size={14} /> GitHub</a></Button></div>
        </header>

        <main className="dashboard-content">
          <section className="page-heading">
            <div><div className="eyebrow"><Radio size={13} /> Real-time mobility observability</div><h1>Tracking is a systems problem.</h1><p>Follow one synthetic location event through freshness, ordering, fanout, and the capacity model. Every number is labeled as measured or illustrative.</p></div>
            <div className="heading-meta"><Badge variant="outline"><Check size={12} /> Event ordering</Badge><Badge variant="outline"><Check size={12} /> Freshness</Badge><Badge variant="outline"><Check size={12} /> Backpressure</Badge></div>
          </section>

          <section className="panel-grid" id="live">
            <Card className="panel-card">
              <div className="panel-heading"><div><h2>Live trip overview</h2><p>One trip · synthetic route · latest useful point</p></div><Badge variant={gapNow ? "warning" : "success"}><span className="status-dot" /> {gapNow ? "Signal gap" : "Position fresh"}</Badge></div>
              <MapPanel sequence={accepted} tick={accepted - 42} />
              <div className="metric-row">
                <div className="metric-cell"><span className="metric-label">Position age</span><strong className="metric-value">{gapNow ? `${(2.2 + (tick % 4) * .3).toFixed(1)}s` : `${(0.2 + (tick % 4) * .1).toFixed(1)}s`}</strong><span className="metric-sub">{gapNow ? "Last observation aging" : "Since server received"}</span></div>
                <div className="metric-cell"><span className="metric-label">Sequence</span><strong className="metric-value">{String(accepted).padStart(4, "0")}</strong><span className="metric-sub">Session scoped</span></div>
                <div className="metric-cell"><span className="metric-label">Request → stream</span><strong className="metric-value">{slowNow ? "0.8s" : `${72 + ((tick * 19) % 58)}ms`}</strong><span className="metric-sub">Demo simulation only</span></div>
                <div className="metric-cell"><span className="metric-label">Accepted fixes</span><strong className="metric-value">{accepted}</strong><span className="metric-sub">Synthetic event count</span></div>
              </div>
            </Card>

            <div className="side-stack">
              <Card className="panel-card">
                <div className="panel-heading"><div><h2>Failure scenario</h2><p>See how the customer-facing state changes</p></div><Siren size={17} color="#777" /></div>
                <div className="scenario-controls">
                  <Select value={scenario} onValueChange={(value) => setScenario(value as Scenario)}>
                    <SelectTrigger aria-label="Choose a tracking failure scenario" className="scenario-select"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="normal">Normal GPS updates</SelectItem><SelectItem value="gap">Network gap · 4 seconds</SelectItem><SelectItem value="reorder">Out-of-order event</SelectItem><SelectItem value="slow">Slow subscriber</SelectItem></SelectContent>
                  </Select>
                  <Button variant="secondary" size="icon" aria-label={running ? "Pause simulation" : "Resume simulation"} onClick={() => setRunning((value) => !value)}>{running ? <Pause size={15} /> : <Play size={15} />}</Button>
                </div>
                <div className="event-list" aria-live="polite" aria-label="Recent simulated system events">
                  {events.map((event) => <div className="event-row" key={event.id}><span className={`event-indicator ${event.type === "ok" ? "" : event.type}`} /><div><div className="event-name">{event.name}</div><div className="event-detail">{event.detail}</div></div><span className="event-time">{event.time}</span></div>)}
                </div>
              </Card>
              <Card className="chart-card panel-card">
                <div className="panel-heading" style={{ padding: "0 0 8px" }}><div><h2>Freshness over time</h2><p>Client-side simulated receive age</p></div><Badge variant="outline"><Activity size={12} /> LIVE</Badge></div>
                <div className="chart-wrap" style={{ height: 128 }}><ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{ top: 8, right: 4, bottom: 0, left: -16 }}><defs><linearGradient id="freshnessFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#06c167" stopOpacity={0.19} /><stop offset="95%" stopColor="#06c167" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#303030" vertical={false} /><XAxis dataKey="second" tick={{ fontSize: 8, fill: "#969696" }} axisLine={false} tickLine={false} interval={5} /><YAxis tick={{ fontSize: 8, fill: "#969696" }} axisLine={false} tickLine={false} width={36} /><Tooltip contentStyle={{ background: "#1b1b1b", color: "#f5f5f5", borderRadius: 9, borderColor: "#383838", fontSize: 10 }} /><Area type="monotone" dataKey="freshness" stroke="#06c167" strokeWidth={2} fill="url(#freshnessFill)" isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
                <div className="chart-caption"><span>0 ms</span><span>Freshness age · synthetic</span><span>3,000 ms</span></div>
              </Card>
            </div>
          </section>

          <section className="section-block" id="capacity">
            <div className="section-heading"><div><div className="eyebrow"><Gauge size={13} /> Capacity lab · scenario model</div><h2>What would one million streams require?</h2><a href="https://github.com/0xMudit/x1-realtime-tracking/blob/main/docs/architecture/CAPACITY_AND_SCALE.md" target="_blank" rel="noreferrer" className="capacity-doc-link">Open the assumptions and architecture notes <ArrowRight size={13} /></a></div><p>Change the workload and see the implied ingress, egress, and fleet size. These are planning assumptions, not measured production capacity.</p></div>
            <div className="capacity-layout">
              <Card className="panel-card">
                <div className="panel-heading"><div><h2>Workload assumptions</h2><p>Model active trips and the customer fanout ratio</p></div><Badge variant="outline"><Code2 size={12} /> Editable</Badge></div>
                <div className="capacity-controls">
                  <label><span className="field-label">Active trips / drivers</span><Input className="field-input" type="number" min={100} max={2000000} step={10000} value={trips} onChange={(event) => setTrips(Math.max(100, Math.min(2_000_000, Number(event.target.value) || 100)))} /></label>
                  <label><span className="field-label">Location interval · seconds</span><Input className="field-input" type="number" min={1} max={60} value={updateInterval} onChange={(event) => setUpdateInterval(Math.max(1, Math.min(60, Number(event.target.value) || 1)))} /></label>
                  <label><span className="field-label">Subscribers per trip</span><Input className="field-input" type="number" min={0} max={10} value={subscribers} onChange={(event) => setSubscribers(Math.max(0, Math.min(10, Number(event.target.value) || 0)))} /></label>
                </div>
                <div className="capacity-kpis">
                  <div className="capacity-kpi"><span>Persistent customer streams</span><strong>{formatNumber(streams)}</strong></div>
                  <div className="capacity-kpi"><span>Ingest requests / second</span><strong>{formatNumber(requestRate)}</strong></div>
                  <div className="capacity-kpi"><span>Raw ingest payload / second</span><strong>{formatNumber(rawIngestMBps)} MB</strong></div>
                  <div className="capacity-kpi"><span>Raw fanout payload / second</span><strong>{formatNumber(rawFanoutMBps)} MB</strong></div>
                </div>
                <div className="assumption-note"><strong>Planning only:</strong> 512-byte event payload; 25k persistent streams per gateway and 10k events/s per partition at a 70% target utilization. These capacity knobs are illustrative until X1 benchmarks each component under failure and records a real environment.</div>
              </Card>
              <Card className="chart-card panel-card">
                <div className="panel-heading" style={{ padding: "0 0 8px" }}><div><h2>Traffic grows with active trips</h2><p>At the selected update interval</p></div><Badge variant="warning">MODEL</Badge></div>
                <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={planningCurve} margin={{ top: 10, right: 9, bottom: 0, left: -10 }}><defs><linearGradient id="ingestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#eee" stopOpacity={0.15} /><stop offset="95%" stopColor="#eee" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#303030" vertical={false} /><XAxis dataKey="label" tick={{ fontSize: 9, fill: "#969696" }} axisLine={false} tickLine={false} /><YAxis tick={{ fontSize: 9, fill: "#969696" }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: "#1b1b1b", color: "#f5f5f5", borderRadius: 9, borderColor: "#383838", fontSize: 10 }} /><Area type="monotone" dataKey="ingress" name="Ingest · k req/s" stroke="#eee" strokeWidth={2} fill="url(#ingestFill)" isAnimationActive={false} /><Area type="monotone" dataKey="streams" name="Streams · k" stroke="#06c167" strokeWidth={2} fill="transparent" isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
                <div className="capacity-kpis"><div className="capacity-kpi"><span>Gateway replicas @ planning limit</span><strong>{formatNumber(gateways)}</strong></div><div className="capacity-kpi"><span>Partitions @ planning limit</span><strong>{formatNumber(partitions)}</strong></div></div>
              </Card>
            </div>
          </section>

          <section className="section-block" id="architecture">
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
              <div className="panel-heading"><div><h2>Fanout is its own scaling problem</h2><p>One driver's accepted update can reach many customer sessions.</p></div><Badge variant="outline"><Network size={12} /> Independent tier</Badge></div>
              <div className="insight-grid" style={{ padding: "0 20px 20px" }}>
                <div className="capacity-kpi"><span>Gateway connection budget</span><strong>Bounded per client</strong><p>Isolate slow readers, coalesce intermediate map positions, and resnapshot after reconnect.</p></div>
                <div className="capacity-kpi"><span>Operational state</span><strong>Newest useful fix</strong><p>Keep current trip snapshots optimized for freshness, not heavy historical queries.</p></div>
                <div className="capacity-kpi"><span>Durable history</span><strong>Replayable record</strong><p>Write history asynchronously with an explicit retention and privacy policy.</p></div>
              </div>
            </Card>
          </section>

          <section className="section-block" id="research">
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

          <section className="section-block" id="guarantees">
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

          <footer className="footer"><span>© 2026 X1 Systems Lab · synthetic data only</span><div className="footer-links"><a href="https://github.com/0xMudit/x1-realtime-tracking/blob/main/docs/RESEARCH_AND_DESIGN.md" target="_blank" rel="noreferrer">Research brief</a><a href="https://github.com/0xMudit/x1-realtime-tracking/issues" target="_blank" rel="noreferrer">Roadmap</a><a href="https://github.com/0xMudit/x1-realtime-tracking/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer">Contributing</a><a href="https://github.com/0xMudit/x1-realtime-tracking" target="_blank" rel="noreferrer">GitHub</a></div></footer>
        </main>
      </div>
    </div>
  );
}
