# How does X1 share a city and process events?

[Ride demo](https://x1-kashmir.vercel.app/) · [Control Room](https://x1-kashmir.vercel.app/engineering) · [Reproduce the backend](../../platform/README.md) · [Interview notes](../RESUME.md)

Two visitors book the same cab. One receives a reservation and the other receives HTTP 409. A stale map may show a free driver for a few seconds. The conditional write to the shared reservation record settles the race.

## Which services participate?

```mermaid
flowchart TD
  A[Passenger browser] -->|Create or change a ride| B[Next.js journey API]
  B -->|Check revision and driver hold| C[(Private Blob records)]
  D[H3 city API] -->|Road network and simulation checkpoint| C
  D -->|Occupancy SSE and city snapshots| A
  E[OSRM and Photon] --> D
  D -. Synthetic GPS batch .-> F[Render Node gateway]
  B -. Lifecycle without visitor coordinates .-> F
  F -->|Trip key| G[Aiven Kafka x1.location.v1]
  G --> H[Projection worker]
  H -->|Event history and high water mark| I[(Neon PostgreSQL)]
  H -->|Atomic sequence check| J[(Upstash Redis)]
  J -->|Pub/Sub| K[Gateway subscribers]
  K -->|SSE| L[Tracking clients]
  I -->|Recovery snapshot| K
  I --> M[Pipeline metrics]
  M --> N[Engineering Control Room]
  B -->|Completed handler samples| J
  D -->|Availability samples| J
  J -->|Rolling web metrics| N
```

The hosted demo uses private Vercel Blob for shared records. A local Next.js process defaults to in-memory records. Render runs the HTTP gateway and Kafka consumer in one free Node service. The web tier exports batches after responding and reads aggregate pipeline metrics through the authenticated gateway. The browser still uses the city API for reservations. A gateway cold start can delay telemetry or lose a batch while rides continue. The [local stack](../../platform/compose.yaml) supports outage and load tests without affecting the demo.

## How do visitors share one simulation?

1. The pickup maps to an H3 resolution-8 cell. The server generates circuits around the cell center and persists each road once. The first successful conditional write determines the layout.
2. A room starts with a 145-second warmup. Its checkpoint includes the pseudorandom generator, scenario, queued orders, actor state, driver economics and counters. Stored indices restore shared road identity.
3. Active visitors fetch a checkpoint every ten seconds and when a hidden tab becomes visible. A scenario change requests a new checkpoint immediately. Other visitors see it on their next refresh. An active client advances the simulation between checkpoints. A client may temporarily differ while it predicts motion or holds a driver.
4. The normal 1× road ETA mode uses the shared room. Alternative dispatch policies and accelerated replay remain personal experiments. A room resets after 30 minutes without updates or when its 12-hour layout expires. Each cell is independent.
5. The reservation feed carries held driver IDs and server time. It renews after 24 seconds and uses polling on failure. A checkpoint refresh and a reservation event can arrive in either order. A driver is held by the booking API regardless of the client's animation.

The desktop and mobile ride panel can collapse independently from navigation. Hiding it leaves the form mounted. Map selection and role changes can restore it. A visitor's 30-second pickup and 30-second ride keep running while it is hidden.

## What survives a failure?

| Failure | Expected behavior | Limit |
| --- | --- | --- |
| Two visitors claim the same driver | One conditional write wins | Inventory and ride creation are separate records |
| Room service unavailable | Browser can use locally routed vehicles | Local motion can diverge until the next successful refresh |
| Kafka worker interrupted | Resume consumption from the stored offset | Requires retained Kafka data |
| Duplicate or late event | PostgreSQL deduplicates by trip and sequence, newest state only advances | Each source must supply increasing sequences |
| Redis unavailable | Durable snapshots are available through PostgreSQL and the worker retries | Live delivery can stall during an outage |
| Gateway loses its subscription | Reconnect reads the latest state and ignores old sequence numbers | Intermediate positions may be skipped |
| Slow SSE consumer | Keep only the newest pending position until drain | Historical replay uses PostgreSQL |
| Gateway unavailable before Kafka acknowledgment | Booking is preserved and the export logs a warning | Best-effort export can lose telemetry. A durable outbox is future work |

The hosted Kafka topic has two partitions. The local test uses six partitions with a single replica. The worker writes history and latest state in one SQL statement, then updates Redis with a Lua sequence check. On replay, an already-persisted trip recovers from its latest durable row. Redis Pub/Sub delivers updates to multiple gateways. The local test runs two gateway servers on separate ports in one process.

## How are metrics calculated?

- **Fix age** uses the difference between database time and the newest synthetic fix timestamp in the preceding 60 seconds.
- **P95 ingestion lag** measures the 95th percentile from simulation sample time through the database insert. It includes processing and transport. It does not measure Kafka offset lag.
- **Web handler metrics** merge up to 10,000 raw samples from the last 60 seconds in Redis. The instance count reflects distinct reporting runtimes. Open streams and in-flight requests are local. The web cache ratio covers recent reservation lookups. The gateway hit and miss counters cover trip snapshot reads for the lifetime of those Redis keys.
- **Delivery rate** in the benchmark counts durable rows per elapsed second. One batch may contain many events.

## What did the tests establish?

A local test on 15 December 2026 persisted **10,000 distinct events in 13.16 seconds**, about **760 events/s**. It sent 100 batches for 100 synthetic trips through a single Kafka broker. Timing ended when PostgreSQL held all events. The run also checked 100 latest rows, a restarted worker, an actual Redis stop and restart, two gateway subscribers, stale and duplicate fixes and a deliberately blocked reader.

This is one developer-machine run. It makes no claim about peak throughput, sustained traffic, availability or a million connected sockets. Further work includes a durable outbox, automatic gateway failover and sustained multi-host benchmarks.

### Hosted verification on 15 December 2026

The [hosted test](../../platform/hosted-uat.mjs) matched a Vercel checkpoint by layout ID and sequence to **100 vehicle fixes** in Neon. It also verified a 401 without a bearer token, a rejected invalid sequence, an SSE update, a duplicate replay, a late fix and increasing Redis hit and miss counters. A separate pair of clients observed the same reservation and release. The booking race returned one 201 and one 409. A 60-second Control Room sample included 11 journey requests from three reporting instances. These figures describe a functional check, not a capacity test.
