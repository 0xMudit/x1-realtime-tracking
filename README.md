# X1 Kashmir — Follow the trip, not a stale dot.

**X1 Kashmir is a real-time ride and delivery tracking system built to answer one deceptively hard question: where is the driver now, and how sure are we?**

A phone can lose signal halfway down a street. GPS can drift. Retries can duplicate updates. A customer's map still needs to feel current, while the system avoids showing a stale point as truth. X1 is a hands-on system design project that makes those problems visible in a shareable web demo, then grows the solution into a data-intensive streaming platform.

> **What works today?** A Go service accepts versioned GPS fixes, rejects invalid or old updates, keeps the latest trip state, and streams snapshots and live changes over Server-Sent Events. A built-in simulator drives the map without credentials or a mobile app. The current store is intentionally in-process; distributed durability and scale are planned work, not claims.

## Open the dashboard

```sh
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The Next.js dashboard uses React and shadcn/ui components, with an interactive synthetic tracking demo and an editable capacity model. No credentials or real location traces are needed.

The Delhi map contains **30 synthetic vehicles across five balanced sectors**, each with its own cached OSRM road route. Search and filter the fleet, select a vehicle to inspect its event-like state, and toggle route, trail, density, follow, and fullscreen views. See the [fleet simulation notes](docs/architecture/DELHI_FLEET_SIMULATION.md) for route provenance, overlap results, and limitations. Run `python scripts/validate_fleet.py` to verify the checked-in profile and route cache; route regeneration (`python scripts/build_fleet_routes.py`) uses public geocoding and routing services.

The Go API runs separately:

```sh
go run ./cmd/x1
```

It listens on [http://localhost:8080](http://localhost:8080). The browser simulator is currently a frontend simulation; it does not imply that the dashboard is connected to distributed backend infrastructure.

## Why build this?

This project explores the seam between **stream processing, geospatial data, and user-visible freshness**. It asks what happens when updates arrive late or twice, the driver's phone reconnects, one customer falls behind, and traffic grows beyond a single process. The goal is not to reproduce Uber's private architecture. It is to study public engineering lessons, make defensible design choices, and measure what this implementation can actually do.

## What stack is used?

The reviewer-facing dashboard is **Next.js 16 + React 19 + TypeScript**, with shadcn/ui open components, Radix primitives, Tailwind CSS 4 design tokens, and Recharts for live and capacity-model graphs. The tracking API is **Go** using the standard library, SSE, and an in-memory store today. Kafka, Redis, and PostgreSQL are proposed next steps—not dependencies hidden behind the demo.

## How does a location get to the map?

```text
Driver simulator / mobile app
        │ HTTPS: trip, device, sequence, GPS fix
        ▼
Go location API ── validate + dedupe + order ──► event stream (planned: Kafka)
        │                                                │
        ▼                                                ▼
current trip snapshot (today: memory; planned: Redis) ◄─ processor
        │
        ▼ SSE (today; WebSocket gateway is a design option)
customer map

PostgreSQL (planned): trip lifecycle and durable trip history
```

The fast path serves **the newest useful position**. A separate history path can preserve points for replay and analytics. Those reads have different latency, retention, and query needs, so X1 keeps them as distinct concerns.

## What can I try?

- `POST /v1/trips/{tripID}/locations` — submit a fix. Send `X-Device-ID`; the JSON body includes a unique `event_id`, increasing `sequence`, `recorded_at`, coordinates, accuracy, speed, and heading.
- `GET /v1/trips/{tripID}/events` — subscribe to a current snapshot and then live SSE updates.
- `GET /healthz` — process liveness.

Example fix:

```json
{
  "event_id": "01JXEXAMPLE",
  "sequence": 42,
  "recorded_at": "2026-12-14T10:00:00Z",
  "latitude": 37.7749,
  "longitude": -122.4194,
  "accuracy_m": 8.2,
  "speed_mps": 6.1,
  "heading_deg": 95
}
```

## What is X1 trying to prove?

Not “we used Kafka, therefore it scales.” X1 will make its guarantees, bottlenecks, load assumptions, and measured results inspectable. The target workload and SLO are not frozen yet; [the research and design brief](docs/RESEARCH_AND_DESIGN.md) explains the questions and proposes how to choose them.

The planned journey is:

1. **Reliable contract** — validation, idempotency, ordering, snapshot/reconnect, and an interactive simulator. (Started.)
2. **Measured baseline** — synthetic trip generator, reproducible workload, and p50/p95/p99 latency plus loss/duplicate/staleness metrics.
3. **Durable stream** — Kafka keyed by `trip_id`, consumer lag, replay, and explicit retry/poison-event behavior.
4. **Distributed live state** — Redis snapshots with atomic sequence checks, TTLs, and multi-instance fanout.
5. **Durable trip data** — PostgreSQL lifecycle/history schema, retention, and a failure-safe write path.
6. **Production-shaped behavior** — subscriber authorization, slow-client backpressure, observability, and failure experiments.

See the [GitHub issues](https://github.com/0xMudit/x1-realtime-tracking/issues) for scoped stories and acceptance criteria. Contributors are welcome; start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## What should I read next?

- [Research and design brief](docs/RESEARCH_AND_DESIGN.md) — what public articles and papers teach us, what they do not establish, and the design questions X1 will answer.
- [Architecture decisions](docs/adr/) — the rationale and consequences behind choices as they are made.
- [Capacity and scale design](docs/architecture/CAPACITY_AND_SCALE.md) — the one-million-stream planning model, formulas, architecture, failure cases, and public industry evidence. It separates estimates from measured X1 capacity.
- [Security policy](SECURITY.md) — how to report a vulnerability.

## License

MIT. See [LICENSE](LICENSE).
