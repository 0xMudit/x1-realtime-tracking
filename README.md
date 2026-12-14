# X1 Kashmir

## Try the passenger and driver demo

Open **[X1 Ride Demo](https://x1-kashmir.vercel.app/demo)** to book a synthetic cab, auto, or bike as a guest, see a driver profile and approaching vehicle, switch to the driver console to mark pickup arrival, start the ride as the passenger, and complete a simulated checkout. The map includes a waiting passenger pin and an illustrative request-demand heat layer. An EVM wallet can also sign into a local demo session; no ride payment or chain transaction is requested.

All booking, driver, fare, heat-map, and checkout data in `/demo` are synthetic and browser-local. It does not dispatch real vehicles or process payments. Read the [passenger and driver demo guide](docs/demo/PASSENGER_DRIVER_DEMO.md) for the flow, data sources, architecture boundary, and limitations.

### A real-time mobility tracking lab for the hard parts behind a moving dot.

**What happens when GPS updates arrive late, twice, out of order, or not at all—and thousands of customers are watching?** X1 Kashmir makes those system design questions visible through a dark, interactive Delhi fleet dashboard and a small Go service that accepts location events and streams current trip state over Server-Sent Events (SSE).

![X1 Kashmir feature overview](docs/images/x1-kashmir-promo.svg)

> **Project status:** X1 is a learning and portfolio project, not a production ride service. The browser fleet and failure lab are synthetic client-side scenarios. The Go API is a separate, single-process implementation with in-memory state. It does not handle one million concurrent requests or streams. Capacity numbers in the dashboard are planning calculations, not benchmark results.

[Open the live dashboard](https://x1-kashmir.vercel.app) · [Browse the source](https://github.com/0xMudit/x1-realtime-tracking) · [Follow the demo runbook](docs/demo/README.md)

## What can I explore?

| Dashboard area | What it demonstrates | Evidence label |
| --- | --- | --- |
| Location-aware live fleet | 30 synthetic vehicles (5 cabs, 5 autos, 5 buses, 15 bikes) spread across a 15 km service area; optional pickup requests place 3 cabs, 2 autos, 1 bike, and 1 bus within 2 km | Browser location is permission-gated; routing/assignment is synthetic; map road geometry comes from OSRM or a labeled fallback |
| Vehicle markers | Top-down cab, auto-rickshaw, bus, and motorcycle illustrations with road-aligned heading, shaded details, and ground shadow; cabs are silver, autos green/yellow, buses red with eight visible wheels, and bikes amber | Custom vector artwork; illustrative, not live vehicle imagery |
| Failure scenario lab | Network gap, delay, duplicate, out-of-order, disconnect, slow subscriber, and burst scenarios | Synthetic browser model; not injected into Go |
| Event inspector | The conceptual stages from simulated GPS to map rendering, with disconnected stages called out | Illustrative lifecycle |
| Capacity lab | Editable active-trip, update-interval, payload, and subscriber-fanout assumptions with derived load estimates | Planning model; not measured capacity |
| Go tracking API | JSON location ingest, field validation, per-device monotonic sequence checks, event-ID deduplication, and snapshot-plus-live SSE | Implemented in a single process; memory only |
| Architecture and research notes | Tradeoffs, failure modes, workload math, and lessons from public engineering sources | Design study; industry systems are not inferred beyond published evidence |

The dashboard opens directly into a viewport-filling map with a selected vehicle and route. The browser asks for location permission; if declined or unavailable, Delhi remains the default. Use **Trip** on the map to set a city, pickup, and destination. The desktop navigation rail starts collapsed; on phones, use the menu button to open the navigation drawer. Map filters and controls adapt to narrow screens. See [Location-aware fleet placement and pickup dispatch](docs/architecture/LOCATION_AWARE_FLEET.md) for the placement algorithm, batched routing, data flow, and limitations.

### Android Expo app

An Expo Go app is available in [`mobile/`](mobile/README.md). It has passenger, driver, and fleet tabs sharing one synthetic ride flow, a dark map with 30 vehicles and heat zones, location-aware pickup, driver arrival, ride progress, and simulated checkout. Start it with `cd mobile && npm install && npx expo start`, then scan the QR code in Expo Go on Android. Permission is requested only when the user selects current location; Delhi is the default. This native prototype uses guest state on one device and does not dispatch real vehicles or charge a payment method.

### Promo images and system flow

![Location event lifecycle from device to live map](docs/images/event-lifecycle.svg)

![X1 today and the proposed scale-out architecture](docs/images/architecture.svg)

## Start locally

You need Node.js 20.9+ and Go 1.23+.

```sh
git clone https://github.com/0xMudit/x1-realtime-tracking.git
cd x1-realtime-tracking
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The dashboard runs without an API, secrets, or real driver data.

In another terminal, start the Go API:

```sh
go run ./cmd/x1
```

The API listens on [http://localhost:8080](http://localhost:8080). Its event stream can be exercised independently with the commands below. **The current browser fleet is not connected to this API**; the UI labels that separation so synthetic dashboard behavior is not mistaken for backend telemetry.

## How do I send a location and watch SSE?

Submit a location fix with a stable event ID and increasing per-device sequence:

```sh
curl -i http://localhost:8080/v1/trips/demo-trip/locations \
  -H 'Content-Type: application/json' \
  -H 'X-Device-ID: vehicle-01' \
  --data '{"event_id":"evt-0001","sequence":1,"recorded_at":"2026-12-14T10:00:00Z","latitude":28.6139,"longitude":77.2090,"accuracy_m":8,"speed_mps":5.4,"heading_deg":90}'
```

In a second terminal, subscribe to the trip. The API sends the latest snapshot if one exists, then live `location` events. Press Ctrl+C to disconnect.

```sh
curl -N http://localhost:8080/v1/trips/demo-trip/events
```

The JSON contract currently includes `event_id`, `sequence`, `recorded_at`, latitude, longitude, accuracy, speed, and heading. Device identity is supplied in `X-Device-ID`; the server adds `received_at` to emitted locations. Invalid data receives a client error, a non-increasing sequence receives HTTP 409, and a duplicate event ID is idempotently accepted. This is a minimal demo contract: it does not yet include authentication, trip authorization, device session fencing, durable storage, or a production CORS/auth policy.

## What architecture is implemented?

![Implemented path and proposed scale-out services](docs/images/architecture.svg)

Today, one Go process validates incoming fixes, keeps the latest location and ordering metadata in memory, and serves the state to SSE subscribers. A slow subscriber's one-slot buffer is coalesced to the newest useful fix. Restarting the process loses state. The frontend map and its scenario console run separately in the browser.

The scale-out drawing is a design proposal, not deployed infrastructure. It separates the low-latency latest-position path from durable event history and analytics. A partitioned event log, idempotent processor, shared latest-state store, and horizontally scaled subscriber gateways are candidate components to evaluate with load tests. There is no Kafka, Redis, PostgreSQL, H3 index, or multi-region deployment in the current implementation.

## What system problems does X1 study?

- **Freshness:** Is the displayed fix recent enough to trust? Track event time and server receive time separately; mark gaps rather than silently presenting an old point as current.
- **Retries and duplicates:** A mobile client may retry after a timeout even when the first request succeeded. Event identity lets the receiver make retries idempotent.
- **Ordering:** Client timestamps can drift. A monotonic sequence per device helps prevent a delayed packet from rewinding a vehicle's latest position.
- **Reconnect and snapshots:** A reconnecting viewer needs the latest state before it can resume live updates.
- **Slow readers:** A live map generally values the newest position more than every intermediate fix. Bounded buffers and coalescing avoid unbounded memory growth.
- **Fanout:** One driver event may update multiple customer views. Subscriber ratio changes outbound work independently from ingest rate.
- **Geospatial locality:** H3 can help group city activity for analytics and dispatch queries; it is not an event-ordering key or a replacement for a trip stream.
- **History versus live state:** A map needs a compact current position. Replay, audits, and analytics need durable history with their own retention and query costs.

## How should I read the capacity lab?

The workload controls let a reviewer change active trips, update interval, subscribers per trip, and payload sizes. The app calculates request rate, persistent streams, raw payload ingress/fanout, storage estimates, and illustrative gateway/partition counts from visible assumptions.

For example, one million active trips sending a fix every five seconds implies 200,000 location requests/second before retries. At one subscriber per trip, that is also one million persistent customer streams. These are arithmetic planning estimates; they do not show that the X1 service can sustain that workload. They omit protocol overhead, uneven traffic, availability margin, reconnect storms, CPU cost, replication, and real-world payload distributions.

See [Capacity and scale design](docs/architecture/CAPACITY_AND_SCALE.md) for formulas, sizing assumptions, measurement requirements, and failure cases. No measured performance baseline is published yet.

## What is synthetic, measured, or planned?

| Category | Current examples |
| --- | --- |
| Synthetic UI behavior | Vehicle positions and motion, trip lifecycle notices, failure scenarios, freshness chart, and event console |
| Reproducible data facts | Checked-in fleet profile and route cache; route count and validation assertions from `python scripts/validate_fleet.py` |
| Implemented service behavior | Go request validation, event-ID dedupe, per-device sequence enforcement, in-memory latest state, and SSE snapshot/live delivery |
| Planning estimates | One-million-trip scenario, bandwidth/storage formulas, gateway and partition counts |
| Location-aware map and ride demo | Browser-permission pickup pin with Delhi fallback, 30 synthetic vehicles placed within 20 km, pickup and destination autocomplete with a 20 km trip guard, one OSRM road-estimate request per selected trip, and synthetic fallback routes |
| Future work | API-connected browser simulator, benchmark harness, durable stream/history, distributed state, auth, and production observability |

**There is no performance claim hidden in a chart.** The dashboard's simulated freshness and failure controls are labeled synthetic; capacity output is labeled illustrative. A future benchmark should record source revision, hardware, OS, Go version, exact workload, warmup, repeated trial results, and resource usage before making any capacity claim.

## How can I validate the project?

```sh
npm run lint
npm run build
go test ./...
python scripts/validate_fleet.py
```

The current Go API is small and has no external service dependencies. The route validation checks the local synthetic profile and geometry cache; regenerating the checked-in route cache contacts public geocoding/routing services and is not required for normal development. The location-aware map and `/demo` use Photon for place search and the public OSRM demo service for selected trip routing; these calls never run in a simulation tick. Browser geolocation pins the pickup only after the visitor grants permission; denied or unavailable permission leaves Delhi as the fallback. See [the location-aware fleet notes](docs/architecture/LOCATION_AWARE_FLEET.md) and [the passenger and driver demo guide](docs/demo/PASSENGER_DRIVER_DEMO.md).

## What does the demo cover?

The [ride demo](https://x1-kashmir.vercel.app/demo) walks through pickup, destination, ride-type quotes, synthetic driver matching, pickup arrival, passenger-started ride, and checkout. The [demo runbook](docs/demo/README.md) has a 2-minute reviewer tour, recommended clicks, API terminal demo, and an optional local screen-recording checklist. It explicitly identifies simulated panels and estimates; no real booking, driver, or payment service is connected.

## What should I read next?

- [Demo runbook](docs/demo/README.md) — a concise narrated tour and recording guide.
- [Capacity and scale design](docs/architecture/CAPACITY_AND_SCALE.md) — workload assumptions and a proposed 1M-trip architecture, clearly separated from measured capacity.
- [Delhi fleet simulation](docs/architecture/DELHI_FLEET_SIMULATION.md) — route provenance, movement behavior, overlap, and map limitations.
- [Location-aware fleet placement](docs/architecture/LOCATION_AWARE_FLEET.md) — geolocation, radius placement, nearby dispatch, batched routing, privacy, and fallback behavior.
- [Research and design brief](docs/RESEARCH_AND_DESIGN.md) — public engineering references and the lessons X1 is evaluating.
- [Architecture decisions](docs/adr/) — design choices and their tradeoffs.
- [Contributing](CONTRIBUTING.md), [Code of Conduct](CODE_OF_CONDUCT.md), and [Security policy](SECURITY.md).

## Contributing

Issues describe candidate stories and acceptance criteria. Please read [CONTRIBUTING.md](CONTRIBUTING.md), choose an open story, and keep demo measurements clearly separated from assumptions.

## License

MIT. See [LICENSE](LICENSE).
