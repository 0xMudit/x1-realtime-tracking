# X1 Kashmir · résumé and interview notes

[Demo](https://x1-kashmir.vercel.app/) · [90-second walkthrough](https://x1-kashmir.vercel.app/engineering/tour) · [Repository](https://github.com/0xMudit/x1-realtime-tracking) · [Architecture](architecture/STREAMING.md)

## Project entry

**X1 Kashmir — real-time ride simulation**
TypeScript, Next.js, H3, Leaflet, Kafka, PostgreSQL, Redis, Docker

- Built a road-based simulation with 100 vehicles and 100 synthetic passengers per pickup zone, shared checkpoints and conditional reservations that prevent conflicting driver assignments.
- Implemented a Kafka consumer with idempotent PostgreSQL writes, sequence-checked Redis snapshots and bounded SSE fanout. Verified recovery locally after a worker restart and a Redis outage.
- Deployed a managed Kafka, Redis and PostgreSQL pipeline behind an authenticated gateway. Verified shared request metrics across three reporting web instances during a hosted test.
- Persisted 10,000 synthetic events across 100 trips in 13.16 seconds in a local batched benchmark, approximately 760 events/s.

## How should I demonstrate it?

Start the [tour](https://x1-kashmir.vercel.app/engineering/tour). Open the passenger demo, book a vehicle and expand **Why this driver?** Explain why road travel time can outrank straight-line distance. Show the fare lock, pickup PIN and lost-confirmation exercise. Open the [Control Room](https://x1-kashmir.vercel.app/engineering) and identify which counters come from the web instance, which require the streaming stack and which are simulated.

## What should I be ready to defend?

**Why can two people see a free car?** The feed is advisory. A conditional reservation write resolves the race.

**Why keep both Kafka and PostgreSQL?** Kafka retains an ordered log per key for consumer replay. PostgreSQL provides indexed durable history and the latest accepted sequence.

**How does the system avoid duplicates?** A composite key deduplicates event history. An increasing sequence gates state changes. A retried transaction can repeat work without moving the current location backwards.

**What would I improve first?** Add a durable outbox for telemetry export and run a replicated cluster against sustained traffic. Keep the one-million-stream capacity model clearly separate from the measured local benchmark.
