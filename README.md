# X1 Kashmir · Real-time ride tracking

**[Watch X1 in 90 seconds](https://x1-kashmir.vercel.app/engineering/tour)** · [Open the control room](https://x1-kashmir.vercel.app/engineering) · [Reproduce the tests](docs/demo/ENGINEERING.md)

**[Architecture and failure modes](docs/architecture/STREAMING.md)** · [Run Kafka, Redis and PostgreSQL](platform/README.md) · [Résumé and interview notes](docs/RESUME.md)

**[Start a private convoy](https://x1-kashmir.vercel.app/convoy)** · [Web and mobile guide](docs/demo/CONVOY.md)

Travelling in separate cars? Create a room, share its invitation and set the next meeting point. Guests can watch from a browser. Travellers choose whether to share real GPS. Only invite people you trust. This room runs separately from the simulated rides below.

![X1 Convoy creation form beside an illustrated group route](docs/images/convoy.png)

What happens when two passengers request the same cab? A conditional write awards one reservation. In the [shared booking test](scripts/shared-uat.mjs), the other request receives a conflict. Try the tour to see H3 driver discovery, a road closure and payment recovery on the Delhi sample.

**[Book a ride in Living City](https://x1-kashmir.vercel.app/)** while 100 simulated passengers request trips, board, pay and rate drivers. Open **Living City** on the map to follow an event, compare dispatch rules or rewind the last five minutes. [Read the walkthrough](docs/demo/LIVING_CITY.md).

City traffic starts at **1×**. Book a cab, auto, bike or bus. Your driver arrives **30 seconds after assignment** and reaches the destination **30 seconds after you start the ride**. Living City and Rush Hour offer optional faster playback for experiments.

**Can 64 cabs handle 300 ride requests?** [Start Rush Hour](https://x1-kashmir.vercel.app/#rush) and change how the fleet responds. In the [Delhi sample](https://x1-kashmir.vercel.app/#rush/delhi), pooling reduced the peak queue from 133 to 82 with repositioning enabled. [Reproduce the comparison](docs/demo/RUSH_HOUR.md).

[Live tracking](https://x1-kashmir.vercel.app/#live) · [Go server](cmd/x1/main.go) · [Measured results](docs/UAT.md) · [Ride simulation](https://x1-kashmir.vercel.app/) · [Feature catalog](docs/FEATURES.md)

![X1 Kashmir live fleet dashboard showing synthetic Delhi cabs, autos, buses, and bikes on a dark map](docs/images/live-fleet-dashboard.png)

<p align="center"><em>Live fleet dashboard · synthetic Delhi data · selected vehicle, route, and tracking controls</em></p>

> **Project status:** This is a learning and portfolio project, not a production ride service. Vehicle positions and ride activity are synthetic. The Go API is a single-process prototype with in-memory state. Capacity charts are arithmetic planning estimates, not benchmark results; X1 makes no one-million-request or production-scale claim.

## Can I see a real event move through the system?

Open the [ride map](https://x1-kashmir.vercel.app/) and the [Control Room](https://x1-kashmir.vercel.app/engineering) side by side. The map drives synthetic fleet checkpoints. A Render gateway sends them through Aiven Kafka. A worker records history in Neon PostgreSQL and publishes the newest position through Upstash Redis. Watch the latest fix age reset as batches arrive. A sleeping gateway takes time to wake.

The [hosted verification](platform/hosted-uat.mjs) matched **100 vehicle fixes** to one web checkpoint. A separate booking test measured completed requests across **three reporting instances**. See [how to reproduce the checks](platform/README.md#how-do-i-verify-a-hosted-installation) and [what the numbers mean](docs/architecture/STREAMING.md).

## What can I try?

| Experience | What you can explore | Important boundary |
| --- | --- | --- |
| [Rush Hour](https://x1-kashmir.vercel.app/#rush) | Compare road ETA matching, H3 demand, surge, pooling and repositioning. Inspect noisy GPS, replay a trip or share the clock. | Local roads within 20 km or a repeatable Delhi sample. Congestion and fares are modeled. |
| [Live fleet dashboard](https://x1-kashmir.vercel.app/#live) | Dark map, 30 synthetic vehicles and a collapsible vehicle card with route, trail, density and playback controls | Browser simulation; no real driver locations and no connection to the Go API |
| [Passenger / driver demo](https://x1-kashmir.vercel.app/) | Explore a 100-vehicle fleet, tap a bright vehicle to book that driver, compare fares, verify pickup by PIN, reroute, check out and rate the ride | Shared guest links expire after 24 hours. Supply, dispatch and payments are simulated. |
| Go tracking API | Submit location events, inspect validation and idempotency, and subscribe to snapshot-plus-live updates over SSE | One process; latest state and subscriber buffers are in memory |
| Android Expo app | Passenger, driver and fleet prototype | Separate from the hosted web guest sessions |

### The passenger flow

The browser asks for location permission and uses the granted position as pickup. If permission is denied or unavailable, the demo starts at Connaught Place, Delhi. Open **City view** to see the wider fleet. Select a bright vehicle to preview its pickup route, enter a destination and confirm the driver ID and fare. For automatic matching, choose a ride type. The dispatcher ranks eligible vehicles within 2 km by road pickup time. Watch the driver approach, start the ride and replay the final route from the receipt after checkout.

**Try a handoff.** Book with Manual dispatch, open the driver link in another browser and decline the first offer. Watch the passenger screen switch candidates. Accept, verify the pickup PIN and follow the route to checkout. The [ride guide](docs/demo/PASSENGER_DRIVER_DEMO.md) covers pricing, trip sharing, storage and geographic providers.

## What system-design problems does X1 explore?

- **Freshness:** Is the position recent enough to trust? Keep event time and server receive time distinct.
- **Retries and duplicates:** Make a repeated event safe to accept with a stable event ID.
- **Ordering:** Prevent a delayed fix from rewinding a vehicle by enforcing monotonic device sequence numbers.
- **Reconnects:** Send a current snapshot before the client resumes consuming live events.
- **Slow readers:** Bound per-subscriber buffering and coalesce intermediate positions when the newest location is more useful.
- **Fanout:** Separate driver update ingestion from the multiplied work of delivering updates to interested passenger sessions.
- **Spatial locality:** Evaluate H3 for grouping and neighborhood queries without treating it as a message-ordering mechanism.
- **History vs. current state:** Keep the map's latest position path distinct from replay, auditing, and analytics storage.

![X1 location event lifecycle](docs/images/event-lifecycle.svg)

### What is implemented, and what is proposed?

| Implemented in this repository | Proposed design only |
| --- | --- |
| Go HTTP location ingest and request validation | Partitioned durable event log (for example, Kafka) |
| Event-ID deduplication and per-device sequence checks | Horizontally scaled stream processors and gateway fleets |
| In-memory latest position and snapshot-plus-live SSE | Shared latest-state store (for example, Redis) and durable history (for example, PostgreSQL or a lake) |
| Synthetic browser scenarios, map, and capacity calculator | Multi-region failover, production dispatch, measured SLOs, and million-trip capacity |

![Implemented X1 service and proposed scale-out architecture](docs/images/architecture.svg)

The hosted dashboard simulates fleet events in the browser. The ride demo stores shared trips through a Next.js route handler and private Vercel Blob storage. The Go tracking prototype is independent. The capacity lab models a proposed architecture.

<details>
<summary>View the architecture page in the web dashboard</summary>

![X1 architecture page showing the proposed ingest, log, processing, current-state, fanout, and history boundaries](docs/images/architecture-page.png)
</details>

## How should I interpret the capacity numbers?

The capacity lab exposes its assumptions so you can change them. For example, one million active trips sending a fix every five seconds implies:

```text
1,000,000 trips ÷ 5 seconds = 200,000 location updates/second
```

At one interested passenger stream per trip, that also implies one million persistent streams. Outbound delivery load depends on the subscriber fanout ratio. These figures are workload arithmetic; they say nothing about X1's measured throughput. CPU, protocol overhead, uneven city load, reconnect storms, replication, and failure headroom still need benchmarks. See [capacity and scale design](docs/architecture/CAPACITY_AND_SCALE.md).

<details>
<summary>View the capacity lab screenshot</summary>

![Capacity lab with one million active trips, a five-second update interval, one subscriber per trip, and derived planning estimates](docs/images/capacity-lab.png)

<em>Illustrative controls and outputs. The chart and replica/partition counts are not benchmark evidence.</em>
</details>

## What is the stack?

- **Web:** Next.js, React, TypeScript, shadcn-style UI components, Leaflet, and Recharts.
- **API:** Go HTTP handlers and Server-Sent Events.
- **Native companion:** Expo / React Native with Expo Router.
- **Map data:** OpenStreetMap tiles, Photon geocoding, and OSRM routing as best-effort public demo services.
- **Deployment:** Vercel for the web app.

## How do I run it locally?

Requirements: Node.js 20.9+, Go 1.23+, and (for the native app) Expo Go on Android.

```sh
git clone https://github.com/0xMudit/x1-realtime-tracking.git
cd x1-realtime-tracking
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To run the independent Go API in another terminal:

```sh
go run ./cmd/x1
```

The API listens on [http://localhost:8080](http://localhost:8080). Post a sample location:

```sh
curl -i http://localhost:8080/v1/trips/demo-trip/locations \
  -H 'Content-Type: application/json' \
  -H 'X-Device-ID: vehicle-01' \
  --data '{"event_id":"evt-0001","sequence":1,"recorded_at":"2026-12-14T10:00:00Z","latitude":28.6139,"longitude":77.2090,"accuracy_m":8,"speed_mps":5.4,"heading_deg":90}'
```

Replace `recorded_at` with a current UTC timestamp when replaying the sample; the API rejects stale location fixes.

Subscribe to trip updates from a second terminal:

```sh
curl -N http://localhost:8080/v1/trips/demo-trip/events
```

Run project checks:

```sh
npm run lint
npm run build
go test ./...
python scripts/validate_fleet.py
```

For the Android companion, follow [`mobile/README.md`](mobile/README.md). It has its own lint and TypeScript checks.

## Where is the detailed documentation?

Start at the [documentation index](docs/README.md). It links the architecture and scale notes, research brief, fleet simulation details, API decisions, ride-demo walkthrough, and contribution guides. For a reviewer tour, see the [demo runbook](docs/demo/README.md).

To establish a local baseline, run `go run ./cmd/loadgen -trips 10 -interval 1s -jitter 200ms -duration 60s -subscribers 1 -reconnect-burst 5 -seed 42`. See the [benchmark methodology](docs/benchmarking/BASELINE.md) before interpreting or publishing results.

## Contributing

Issues describe candidate stories and acceptance criteria. Please read [CONTRIBUTING.md](CONTRIBUTING.md), keep synthetic behavior clearly labeled, and do not present planning calculations as measured results. X1 is distributed under the MIT License; see [LICENSE](LICENSE).
