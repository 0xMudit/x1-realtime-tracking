# X1 capacity and scale design

Related implementation story: [#16](https://github.com/0xMudit/x1-realtime-tracking/issues/16).

> **Claim boundary:** X1 does not currently handle one million concurrent streams or requests. The running Go API is a single process with in-memory state. This document and the dashboard's capacity lab show an explicit *design workload and sizing model*, not measured product capacity. A scale claim requires a distributed implementation and repeatable load tests on a named environment.

## What does “one million concurrent” mean?

Concurrency and request rate are different quantities. One million HTTP requests arriving at once is a burst; one million open SSE/WebSocket connections is a persistent connection problem; one million active drivers sending location fixes is an ingestion-throughput problem. They need separate workload definitions and different limits.

The X1 planning scenario starts with **1,000,000 active trips**, one location-producing driver per trip, and one persistent customer stream per trip. At one location fix every five seconds, this implies:

| Quantity | Planning value | Derivation |
| --- | ---: | --- |
| Active driver producers | 1,000,000 | one per active trip |
| Persistent customer streams | 1,000,000 | trips × subscribers per trip |
| Average ingest request rate | 200,000 requests/s | trips ÷ 5-second interval |
| Application payload ingress | 102.4 MB/s | 200,000 × 512-byte payload |
| Application payload fanout | 102.4 MB/s | 200,000 events × one recipient × 512 bytes |

These are arithmetic estimates, not observed performance. Payload bandwidth excludes HTTP/TLS headers, TCP/IP overhead, compression, retries, broker replication, heartbeats, acknowledgements, reconnect bursts, and skew. If each trip has two viewers, connection count and fanout payload approximately double. A driver making short HTTP posts is not counted as a persistent socket; long-lived driver transports add a separate connection population.

## What component limits would the model imply?

The interactive dashboard exposes the inputs and formulas. Its initial illustrative guardrails are 25,000 persistent streams per gateway at a 70% utilization target, and 10,000 events/s per broker partition at a 70% target. They are deliberately visible configuration assumptions, **not benchmark results or recommended vendor limits**.

At the planning scenario above, these assumptions give:

```text
effective streams per gateway = 25,000 × 0.70 = 17,500
gateway replicas = ceil(1,000,000 / 17,500) = 58

effective events/s per partition = 10,000 × 0.70 = 7,000
active partitions = ceil(200,000 / 7,000) = 29
```

Those counts have no additional availability margin. A production exercise would add N+1 or zone-loss headroom, measure skewed trip keys, reconnect storms, TLS and kernel costs, rolling deploy behavior, and backpressure. Partition count also does not equal consumer count: consumer parallelism is constrained by partition assignment, processing cost, and downstream capacity.

## What architecture could support this workload?

```mermaid
flowchart LR
  D[Driver apps] --> E[Regional edge / auth / rate limits]
  E --> I[Location ingest API]
  I -->|key: trip_id| K[(Kafka location log)]
  K --> P[Idempotent stream processor]
  P -->|atomic epoch + sequence check| R[(Redis latest trip state)]
  P -->|async durable path| H[(PostgreSQL history / lake)]
  R --> G[Regional SSE / WebSocket gateways]
  G --> C[Customer apps]
  P -. aggregates by cell .-> A[H3 / geo analytics]
```

### 1. Ingest and event identity

Authenticate a device session against the trip before accepting data. Use a stable event ID for retries and a server-issued session epoch plus monotonic sequence for ordering. A duplicate with the same payload is idempotent; a conflicting payload, stale sequence, or fenced session is an explicit outcome. Client wall time is diagnostic and cannot decide which fix is newest. Apply per-device and per-trip limits before a faulty client can consume the shared pool.

### 2. Partition and process

Key the event log by `trip_id` to keep one trip's state transitions ordered within a partition. Do not partition only by city: one hot city can overload a partition, and unrelated trips do not need a global order. Measure key skew, consumer lag, serialization cost, retries, and replay time. A poison event needs a bounded retry policy and a dead-letter or quarantine path; an unbounded retry loop can block progress for its partition.

### 3. Serve the newest useful fix

Keep a compact latest-state record per active trip with a TTL and atomic epoch/sequence comparison. A snapshot-on-subscribe lets a reconnecting customer recover without replaying every intermediate point. Redis is a proposed shared-state option, not an already implemented X1 dependency. If a state write fails after the event is committed, a consumer must be able to replay safely and restore the latest state.

### 4. Fan out independently

Run a gateway tier for long-lived connections and scale it by open streams, outbound bytes, event loop or goroutine pressure, and slow-reader backlog. Publish each accepted latest position to the correct trip subscribers. Bound per-client buffers; for a moving map, replace obsolete queued positions with the newest point, track how much was coalesced, and disconnect a subscriber that cannot recover. The customer can request a snapshot and reconnect. A broker consumer group alone does not broadcast every message to every gateway: the gateway subscription/fanout topology must be designed and load-tested explicitly.

### 5. Keep history and analytics out of the freshness path

The customer map needs a current position and age; compliance, replay, and analytics need durable history. Write both from the event stream with independently measured freshness and completeness. Apply trip-scoped retention, access controls, deletion behavior, and location minimization. H3 can group coordinates for neighborhood or city queries; it is not a replacement for the per-trip key, event ID, or customer stream.

## What failure modes must the system survive?

| Failure | Expected behavior | Evidence X1 needs |
| --- | --- | --- |
| Mobile retry after an ambiguous timeout | Same event has one effect; return original result | duplicate / conflicting-payload load scenario |
| Out-of-order fix | Do not rewind latest position | stale-sequence counter and state assertion |
| Device replacement | Increment session epoch; fence delayed old-device packets | concurrent handoff test with a late old fix |
| Network tunnel or GPS pause | Preserve last fix, age it, visibly mark stale | freshness distribution and reconnect recovery time |
| Slow customer reader | Bound its queue; coalesce or disconnect only that stream | per-gateway backlog, coalescing, and isolation metrics |
| Kafka broker / consumer outage | Ingest behavior follows an explicit durability policy; recover by replay | consumer lag growth and drain time under injected outage |
| Hot city or hot trip key | Detect skew; prevent one shard from exhausting shared capacity | partition-level p50/p99 throughput and skew report |
| Gateway loss / deploy | Reconnect with jitter, reauthorize, and receive a snapshot | reconnect burst and customer-visible freshness during churn |
| Regional failure | Fail over only within tested RPO/RTO; avoid split-brain writers | zone/region fault exercise and recovery evidence |

## What should be measured before a scale statement?

Define a workload contract first: active trips, update interval and jitter, subscriber ratio, geographic mix, payload size, trip duration, reconnect shape, and expected delivery semantics. Then run a warm-up and at least three recorded trials on a fixed revision and environment. Report a range, not the best run.

Measure request rate and accepted rate; ingest and request-to-subscriber p50/p95/p99; subscriber freshness; duplicate, stale, rejected, missed, and coalesced events; per-partition lag and skew; open streams and reconnect success; gateway and processor CPU, memory, network, and file descriptors; plus recovery time under failures. Keep **connection capacity**, **ingest throughput**, **fanout throughput**, and **durable history throughput** as separate results.

There is **no benchmark harness or measured performance baseline in the repository today**. The interactive dashboard is an assumption-driven calculator; it does not generate API traffic. Before publishing any throughput or connection claim, add a reproducible load generator, run it against a named machine and revision, repeat the trial, and record resource consumption, latency percentiles, loss, and recovery behavior. The [demo runbook](../demo/README.md) shows the current API separately from the synthetic dashboard.

## What have Uber, Ola, and delivery platforms made public?

Public engineering posts are useful evidence, but do not reveal a complete competitor tracking stack. X1 uses them as principles and labels the inference boundary:

| Public source | What it actually describes | X1 design lesson | What it does not establish |
| --- | --- | --- | --- |
| Uber, [Real-time Data Infrastructure](https://arxiv.org/abs/2104.00087) | Separate messaging, stream processing, and analytical-serving concerns | Keep live latest state and durable history independently measurable | X1's broker choice, API contract, or capacity |
| Uber, [Kafka disaster recovery](https://www.uber.com/ca/en/blog/kafka/) | Multi-region Kafka recovery patterns in Uber's infrastructure | Plan replay, replication, and failover as explicit operational behaviors | That X1 needs Uber's exact topology |
| Uber, [H3](https://www.uber.com/in/en/blog/h3/) and [Orders Near You](https://www.uber.com/us/en/blog/orders-near-you/) | A hierarchical spatial index used in geospatial workflows and aggregation | Evaluate H3 for locality analytics and cell aggregation | H3 as a location-delivery transport or event-ordering key |
| Ola, [Ola Maps overview](https://blog.olakrutrim.com/navigating-india-journey-of-ola-map/) | A mapping platform that uses anonymized vehicle pings and map data sources | Location can support both live experiences and offline map intelligence | The internal Ola ride-tracking SLA or exact production service topology |
| Ola, [web tracking case study](https://medium.com/%40TechAtOla/high-performant-real-time-tracking-on-web-using-google-map-1fd0f575c1b4) | A browser map-rendering and update approach | Measure client rendering and network-to-map delay separately | Backend throughput or all current Ola clients |
| Blinkit / quick commerce | Public company material explains the delivery business; we did not find a sufficiently detailed public engineering post for the internal tracking pipeline | Model courier position separately from order state, store fulfillment, and ETA | Blinkit's private architecture, database, broker, or connection limits |

X1 is a learning implementation. It borrows broadly applicable ideas—partitioned streams, replay, freshness, geospatial aggregation, independent serving paths—and validates its own design with code and measurements rather than implying access to proprietary systems.

## What does X1 implement today?

The Go demo accepts fixes, keeps latest trip state and subscriber queues in memory, validates basic fields, rejects non-increasing per-device sequences, deduplicates event IDs, and serves snapshot-plus-live SSE. The frontend fleet, live console, failure scenarios, and capacity model are browser simulations; the fleet does not send its points to the Go API. There is no Kafka, Redis, PostgreSQL, authentication, session epoch service, multi-instance fanout, load generator, benchmark baseline, or measured million-stream run yet.

This gap is intentional and visible. The next work is to harden event/session semantics, establish a reproducible baseline, add shared state and durable streaming one seam at a time, and rerun the same workload after each change.

## What powers the interactive map?

The dashboard renders OpenStreetMap standard raster tiles through Leaflet, applies a dark tile treatment, and shows visible OpenStreetMap attribution on the map. Thirty cached OSRM road geometries distribute the 5 cabs, 5 autos, 5 buses, and 15 bikes across five balanced sectors. Vehicle movement, trip lifecycle, and failure scenarios are synthetic browser behavior; they do not feed the Go API and are not system telemetry. The route cache reports shared road-segment diagnostics and records geocoder match names. See the [Delhi fleet simulation notes](DELHI_FLEET_SIMULATION.md) for detail. The fullscreen control expands the map without hiding attribution. OSM data is open, but the community tile service is best-effort and has no SLA; these public tiles are appropriate for a low-volume resume demo, not a customer-facing or high-traffic service. A production system should select and budget for a map provider or host the tile stack itself.

References: [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/), [OSRM demo server notes](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server).
