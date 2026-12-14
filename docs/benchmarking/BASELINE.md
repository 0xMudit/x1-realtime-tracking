# X1 baseline workload

## What does this benchmark measure?

`cmd/loadgen` drives the running Go service with synthetic trip fixes and optional SSE subscribers. It reports request acceptance, rejects, errors, HTTP ingest latency, event delivery counts, and request-to-SSE latency percentiles. It is intended to make the current single-process implementation measurable before infrastructure is added.

It does **not** measure a distributed system, real GPS quality, mobile radio conditions, or cloud capacity. The demo store is in-process and all generated coordinates follow a small synthetic San Francisco route.

## How do I run a repeatable scenario?

Start the service in one terminal:

```sh
go run ./cmd/x1
```

Run a 10-trip workload with one customer stream per trip from another terminal:

```sh
go run ./cmd/loadgen \
  -url http://localhost:8080 \
  -trips 10 \
  -interval 1s \
  -jitter 200ms \
  -duration 60s \
  -subscribers 1 \
  -reconnect-burst 5 \
  -center-lat 37.7749 \
  -center-lon -122.4194 \
  -spread-km 1 \
  -seed 42 \
  -run-id trial-42 \
  -output work/baseline.json
```

On PowerShell, the same flags can be placed on one line or continued with a backtick. `-seed` fixes route offsets, GPS field generation, and per-trip scheduling jitter. Supply `-run-id` to make event IDs deterministic; by default a unique timestamp namespace prevents a repeated seed from colliding with old sequence state in the same server process. Reusing a run ID against a server retaining its old trip state will correctly produce duplicate/ordering rejections, so use a new ID per measured trial unless the test is specifically about retries.

The tool defaults to 10 trips, one update per trip per second, ±200 ms uniform jitter, 30 seconds, one subscriber per trip, no reconnect burst, a one-kilometer synthetic spread, a San Francisco center, and seed 1. `-subscribers 0` measures ingest without steady SSE fanout. `-reconnect-burst 5` adds five extra subscribers per trip halfway through the run; they connect together, disconnect after one second, and reconnect. `-center-lat`, `-center-lon`, and `-spread-km` shift the synthetic route and trip starts for another geographic scenario. Jitter must be smaller than the update interval. Large values of `-trips`, `-subscribers`, or `-reconnect-burst` can exhaust local resources; increase them gradually.

## How should I read the result?

- `attempted_updates`, `accepted_updates`, `rejected_updates`, and `request_errors` describe the ingestion side.
- `ingest_latency_ms` is the HTTP request duration observed by the load generator.
- `delivered_events` counts generated event IDs observed on SSE. Snapshot events from before the benchmark are ignored.
- `subscriber_connections` counts successful SSE response streams, including burst subscribers that reconnect.
- `accepted_updates_per_second` and `average_payload_bytes` summarize throughput and the serialized request size.
- `request_to_sse_latency_ms` is measured from immediately before the HTTP POST until a subscriber reads the matching SSE event. It includes both HTTP ingestion and live fanout; it is not device-to-customer latency.
- `delivery_misses_at_shutdown` counts accepted update IDs still awaiting observation when the run ends. Intermediate updates may be coalesced by the server's latest-point queue, and a subscriber can therefore observe fewer events than were accepted.

Percentiles use nearest-rank samples retained in memory for the run. The benchmark's own memory and HTTP connection pool contribute overhead; record the load-generator machine and server machine separately if they differ.

The service exposes `GET /internal/benchmark-stats` for the local load generator. It reports active trips/subscribers, coalesced update count, current Go heap, and goroutine count. The load generator samples heap and goroutines every 250 ms and reports sampled peaks. This development endpoint is for local measurement; protect or remove it before exposing the Go API publicly. CPU time and process RSS should be captured with the host's process monitor and recorded alongside the JSON output.

## What must accompany a published result?

Include the exact command, git revision, Go version, operating system, CPU/memory, whether client and server shared a host, active trips, interval, jitter, subscribers, duration, seed, and JSON output. Run a warm-up separately from the recorded measurement. Repeat at least three times and report the range or distribution across runs rather than selecting the best run.

Do not compare a changed architecture until the same workload and environment have been used. Do not call a request-to-SSE result an SLO until X1 defines the customer freshness bound and the workload has passed correctness checks.
