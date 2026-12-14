# X1 Kashmir demo runbook

This short tour is designed for a resume reviewer, interviewer, or contributor. It shows the working dashboard first, then the separate Go API. It does not describe the browser simulation as a production stream.

## Two-minute dashboard tour

Open [x1-kashmir.vercel.app](https://x1-kashmir.vercel.app), preferably in a desktop browser.

1. **Start at Overview.** Point out the problem statement and dark mobility dashboard. Mention that all driver locations and profile data are synthetic.
2. **Inspect the Delhi fleet.** Pan/zoom the map, select a cab or bike, enable the route and trail controls, search a vehicle, and try a vehicle/sector filter. Expand the map to fullscreen and return.
3. **Show a lifecycle transition.** Wait for a route completion message or inspect a vehicle. Arrival, delivery, and payment notices are UI simulation states; they do not trigger real orders or payment.
4. **Exercise the failure lab.** Choose duplicate, out-of-order, network gap, or slow subscriber. Explain the modeled behavior and point to the `SYNTHETIC` evidence label. This does not send faults to the Go API.
5. **Open the capacity lab.** Change active trips, update interval, and subscribers per trip. Show how the request rate and customer fanout change. State explicitly: these are formulas with editable assumptions, not measured throughput.
6. **Explain the architecture boundary.** The current Go API is a separate local service with in-memory state and SSE. The web dashboard's vehicle animation does not currently call it. The diagram's Kafka/Redis/PostgreSQL services are proposals.

## Optional API demo

Run the Go service in one terminal:

```sh
go run ./cmd/x1
```

In another terminal, start an SSE subscription:

```sh
curl -N http://localhost:8080/v1/trips/demo-trip/events
```

In a third terminal, post one point:

```sh
curl -i http://localhost:8080/v1/trips/demo-trip/locations \
  -H 'Content-Type: application/json' \
  -H 'X-Device-ID: vehicle-01' \
  --data '{"event_id":"evt-0001","sequence":1,"recorded_at":"2026-12-14T10:00:00Z","latitude":28.6139,"longitude":77.2090,"accuracy_m":8,"speed_mps":5.4,"heading_deg":90}'
```

Observe the accepted response and the matching SSE `location` event. Post the same event ID again to see idempotency; change it to a new event ID but keep sequence `1` to see an HTTP 409 for the stale sequence. Use the current UTC time in `recorded_at` if repeating this demo after the timestamp falls outside the API's accepted ten-minute age window.

## Suggested narration

> “X1 is a system design lab for real-time mobility tracking. The dashboard uses synthetic Delhi routes to make freshness, event ordering, fanout, and failure behavior visible. Its capacity panel is an assumption-driven model, not a benchmark. Separately, a small Go API validates fixes, deduplicates event IDs, enforces per-device sequence order, keeps the latest state in memory, and sends a snapshot plus live SSE updates. The architecture page shows how I would evolve that seam toward durable streaming, shared state, and horizontally scaled fanout—and what I would measure before making a scale claim.”

## Optional screen recording

The repository contains diagrams and this repeatable walkthrough, but does not currently include a screen recording. To create one locally:

1. Open the live dashboard or run `npm run dev` and use a 1440p or 1080p desktop viewport.
2. Hide unrelated notifications and browser tabs; keep the URL visible briefly so viewers can find the demo.
3. Record the six dashboard steps above, then show the optional API terminal if time allows. Aim for 90–150 seconds.
4. Keep the browser's synthetic labels visible when describing modeled behaviors. Avoid showing account information or other personal data.
5. Export MP4 or WebM and add it under `docs/demo/` (or link a hosted video) only after checking playback, captions/narration, and file size. Then replace this section with the real recording link and date.

Any screen capture software that can record a selected window works; on Windows, Xbox Game Bar (`Win+Alt+R`) or OBS Studio are options. Check the capture indicator and output location before recording. A browser activity capture was unavailable in the authoring session, so no fabricated or static image is presented as a video.
