# X1 research and design brief

## If the map shows a dot, what is it promising?

It is promising that the dot is a useful representation of a moving person or vehicle **now**. That promise is harder than receiving latitude and longitude. The point may be delayed, duplicated, inaccurate, reordered, or missing. A map that smoothly animates a bad fix can look more certain while becoming less truthful.

X1 studies the complete path from a device's location observation to a customer-facing position, and the data platform around it: ingestion, stream processing, live state, fanout, history, replay, and measurement.

## What problem are we solving?

For an active trip, accept location observations and make the newest useful observation available to the right subscriber quickly. Keep enough event history to explain, replay, and analyze what happened. Degrade clearly when the signal is stale or uncertain.

This project focuses on **trip tracking**, not dispatch optimization, pricing, or navigation. It does not claim Uber-scale capacity. The dashboard includes a one-million-stream planning scenario to make the math and bottlenecks discussable; its assumptions are illustrative until a distributed implementation is measured. See [Capacity and Scale Design](architecture/CAPACITY_AND_SCALE.md).

## Can X1 handle one million concurrent requests today?

No. The Go API is one process with in-memory trip state, and the browser console simulates its own events. Also, one million open customer streams, one million active drivers, one million requests per second, and a burst of one million HTTP requests are different workloads. The [capacity model](architecture/CAPACITY_AND_SCALE.md) defines one explicit scenario, derives rates, and shows planning-only gateway and partition assumptions. X1 must not call that model a benchmark or production capacity result.

## Why is a GPS feed not just a sequence of database writes?

Because the input is an unbounded stream from intermittently connected devices. Retries are normal; wall clocks drift; fixes can arrive late; and there is no guarantee that the next update will arrive on time. A path is also more than a set of points: the vehicle moves between samples, but its precise intermediate position is unknown.

The research literature describes this as a moving-object/trajectory problem. Streaming systems must reason about windows, incomplete observations, interpolation, and uncertainty. X1 therefore keeps observation time and server receive time, uses a sequence for session ordering, and treats any interpolation or ETA as an estimate with an explicit freshness bound.

## What did the public research teach us?

### 1. Separate freshness from completeness

Uber's [Real-time Data Infrastructure paper (SIGMOD 2021)](https://arxiv.org/abs/2104.00087) describes distinct messaging, stream-processing, and analytical-serving layers. It emphasizes that use cases can make competing demands: some need fresh answers quickly; others value complete, consistent records. A single “real time” guarantee does not fit every consumer.

**X1 takeaway:** the live map should not wait for analytical history writes. Measure freshness and completeness independently. If a location is dropped from the live view, decide whether it remains available for audit/replay.

### 2. Keep operational reads away from heavy analytical queries

Uber's [“Orders Near You” engineering article](https://www.uber.com/us/en/blog/orders-near-you/) describes publishing changes through Kafka, optionally transforming with Flink, then serving geospatial analytics from Pinot. Its key lesson for X1 is architectural separation: OLTP operations and analytical traffic have different access patterns and should not force each other to scale in lockstep.

**X1 takeaway:** Redis is a candidate for the current trip snapshot; PostgreSQL is a candidate for trip lifecycle and durable records. If we later add city-wide questions (for example, update density by area and minute), we should benchmark a separate analytical store instead of turning the customer map's serving path into a warehouse query.

### 3. A spatial index answers spatial questions; it does not deliver the live stream

Uber's [H3 article](https://www.uber.com/in/en/blog/h3/) explains a hierarchical hexagonal grid used for spatial analysis, visualization, and marketplace optimization such as pricing and dispatch. H3 maps coordinates to cells at selectable resolutions, making aggregation and neighborhood analysis practical.

**X1 takeaway:** H3 may help later with city/cell rollups, hot-spot aggregation, or partitioning experiments. It is not automatically needed to push one known trip's latest point to one authorized customer, and it is not a replacement for routing or a road network. We will add it only with a spatial query and benchmark that justify it.

### 4. A trajectory is sampled and uncertain

The [trajectory data management survey](https://arxiv.org/abs/2003.11547) reviews trajectory cleaning, storage, querying, and learning. Work on [real-time geo-stream processing for moving objects](https://ceur-ws.org/Vol-1882/paper12.pdf) highlights a core difference from static points: moving objects continue between observations, but a stream cannot know when the next observation will arrive. Interpolation and prediction can help, yet they introduce uncertainty and must be revised when a better fix arrives.

**X1 takeaway:** do not silently draw stale fixes as current truth. Carry `recorded_at`, `received_at`, accuracy, and sequence. The UI should show age/staleness. Any future smoothing must retain the raw observation and label the rendered position as estimated.

## What are we building, and what is still a hypothesis?

### Current implementation

- Go HTTP API with payload size limits and coordinate/sensor-field validation.
- Per-trip in-memory latest state, event-ID deduplication, and per-device increasing sequence checks.
- SSE subscriptions that send a snapshot, then coalesce queued updates to the freshest point for slow consumers.
- A Next.js/React dashboard with synthetic location simulation, scenario controls, and an illustrative capacity model.

This is a single-process learning slice. State disappears on restart, subscribers are unauthenticated, and it cannot coordinate multiple service instances. It is not production-ready.

### Proposed evolution

| Concern | Starting design hypothesis | Question we need to answer |
|---|---|---|
| Event transport | Kafka keyed by trip ID | How many partitions and what ordering/retention guarantee does the measured workload need? |
| Stream processor | Go consumer first; evaluate Flink only when stateful analytics justify it | Is validation/dedupe simple enough in the service, or do windows and joins make a stream processor worthwhile? |
| Latest state | Redis snapshot with TTL and atomic sequence comparison | What is the reconnect contract and acceptable state-loss window? |
| Live fanout | SSE for browser demo; evaluate WebSocket/gateway sharding as concurrency grows | Is one-way server push sufficient? What is the slow-client policy? |
| Durable records | PostgreSQL for trip lifecycle and bounded/sample-able history | What retention, indexes, and write amplification result from actual update rates? |
| Spatial analytics | H3 or PostGIS only for measured spatial workloads | Which queries need cells, polygons, road snapping, or nearest-neighbor search? |

These are hypotheses, not borrowed claims about Uber internals. Each durable choice belongs in a dated ADR with evidence and costs.

## What would “real time” mean for X1?

We need a workload before we claim an SLO. The first benchmark issue should declare an explicit synthetic scenario: active trips, fixes per second per trip, reconnect bursts, payload size, subscribers per trip, and geographic distribution. Then record, at minimum:

- **Freshness lag:** device observation to customer delivery, p50/p95/p99.
- **Ingest latency:** API receipt to accepted/rejected response.
- **Staleness:** age of latest fix shown at each subscriber.
- **Correctness:** duplicate effects, out-of-order accepts, malformed-input rejects, and missing sequence ranges.
- **Backpressure:** coalesced points, disconnected slow clients, queue depth, and delivery delay.
- **Stream health:** Kafka consumer lag and rebalance/replay time once Kafka exists.
- **Resource cost:** CPU, memory, network bytes, Redis operations, Kafka throughput, and database write rate.

The initial target numbers are deliberately open. We will set them after the baseline, state the environment, and publish the workload and results so another developer can reproduce them.

## What failure cases should a reviewer ask about?

1. **Duplicate retry:** same event ID sent again. It must not move state twice or emit a second logical update.
2. **Out-of-order arrival:** older sequence arrives after newer sequence. It must not rewind the displayed location.
3. **Phone clock skew:** timestamps disagree with arrival order. Ordering must not depend only on client wall clock.
4. **Network gap:** no new fix arrives. The UI must age the last fix and mark stale instead of implying continuous knowledge.
5. **Slow subscriber:** map rendering falls behind. It should receive the latest state or be disconnected; it must not stall ingestion.
6. **Process/consumer restart:** snapshots recover, replay does not create duplicate effects, and clients can resubscribe.
7. **Device replacement:** a new device/session must fence off a delayed old device's updates.
8. **Unauthorized trip ID:** neither ingest nor subscription may expose another person's location.

## What is intentionally outside the first release?

Dispatch matching, surge/pricing, turn-by-turn navigation, ML ETA prediction, continuous location collection after a trip, production identity integration, and multi-region active/active. Each adds a large independent problem. X1 should first establish a correct, measured trip-location contract and a credible way to evolve it.

## Reading list

1. Fu and Soman, [Real-time Data Infrastructure at Uber](https://arxiv.org/abs/2104.00087), SIGMOD 2021. Broad architecture, competing real-time requirements, and operational lessons.
2. Uber Engineering, [“Orders Near You” and User-Facing Analytics on Real-Time Geospatial Data](https://www.uber.com/us/en/blog/orders-near-you/). Kafka/Flink/Pinot path and OLTP/OLAP separation.
3. Brodsky, Uber Engineering, [H3: Uber's Hexagonal Hierarchical Spatial Index](https://www.uber.com/in/en/blog/h3/). Why a hierarchical hex grid helps spatial aggregation and marketplace analysis.
4. Wang et al., [A Survey on Trajectory Data Management, Analytics, and Learning](https://arxiv.org/abs/2003.11547), ACM Computing Surveys. Trajectory processing and analytical problem space.
5. Schmid, [Processing GeoStreams from Moving Objects with Data Stream Management Systems](https://ceur-ws.org/Vol-1882/paper12.pdf), VLDB PhD Workshop 2017. Stream windows, unknown future observations, and moving-object uncertainty.
6. Ola Krutrim, [Navigating India: The Journey of Ola Maps](https://blog.olakrutrim.com/navigating-india-journey-of-ola-map/). Public overview of map data sources and anonymized vehicle pings; it does not specify Ola's ride-tracking API or SLA.
7. Ola Engineering, [High performant real-time tracking on web](https://medium.com/%40TechAtOla/high-performant-real-time-tracking-on-web-using-google-map-1fd0f575c1b4). Client map rendering case study; it is not evidence for backend service capacity.

## What should change when new evidence arrives?

Open an issue with the workload/query or failure mode, cite the evidence, and state what tradeoff changes. Update the relevant ADR and benchmark rather than silently expanding the architecture. A simpler measured design is a stronger result than an impressive diagram with no operational proof.
