# What can I verify in X1?

[Watch the 90-second tour](https://x1-kashmir.vercel.app/engineering/tour) · [Open the control room](https://x1-kashmir.vercel.app/engineering) · [Read the stories](CITY_STORIES.md)

## Why does the cab change its route?

The guided tour computes an isolated sample booking on the cached Delhi road graph. It searches 37 H3 cells, ranks drivers by road time, removes one link in both directions and runs Dijkstra again. Skip between chapters or restart. The last chapter lists the event trace and local computation times. The sample ledger accepts two attempts under one trip key. Only one approval survives. The tour leaves your actual demo trip and the shared driver pool untouched.

## Can two guests book one cab?

Open two independent sessions using the same sample pickup. Select the same vehicle in both and submit both bookings. A private record keyed by pickup cell holds synthetic driver IDs, ride IDs and expirations. Only one conditional write can win for that driver. The hosted implementation uses Vercel Blob with conditional writes. Local tests use process memory. The city feed streams an advisory snapshot every four seconds. Each connection renews after 24 seconds. Hidden tabs disconnect, and a client that loses the stream falls back to six-second polling. The booking API always checks the authoritative store.

Manual offers reserve the candidate list. Accepting or declining prunes the list. Once a ride starts, X1 shortens the reservation to the fixed arrival deadline, so a closed browser does not have to poll for checkout. Cancellation also frees the driver. A failed release can leave a conservative hold until the 24-hour session expires. Inventory and journey data are separate writes. A production system would use a transaction or a durable reconciliation job. Different H3 cells are separate simulations, even at a boundary. Default playback shares scenarios. Changing speed or dispatch policy switches to local playback.

## What does the control room measure?

Redis combines the latest 10,000 completed handler samples across reporting instances. The chart and percentiles use the last 60 seconds of those raw samples. Latencies include handler work and exclude the trip to the browser. Successful trip saves, failed creation requests, duplicate payment submissions and active HTTP handlers have separate counters. In-flight handlers and open streams are local gauges. A failed Redis read falls back to the responding instance. Failed sample uploads can leave gaps. At the chosen unit price the cost estimate extrapolates the observed request rate over 30 days.

The exercises use synthetic events and a virtual clock. GPS age, processing delay and Redis hit rates belong to the exercise. The 10,000-request experiment builds Fetch requests, calls a local handler and yields between batches. It measures the current device and sends no load to the deployed API. The **Shared availability** panel reports local open streams and a shared snapshot P95. Overlapping reads for a cell share one lookup. When Redis is configured, public driver IDs can be cached for two seconds. The hit ratio uses successful cache lookups. It stays blank without reads. Booking writes bypass this cache. The **Fleet event pipeline** panel reads the age and ingestion delay of synthetic fixes persisted by the hosted worker. Open the ride demo in another tab to generate checkpoints. On a cold start, allow the gateway to wake and the next checkpoint to arrive. After a minute without new fixes, age and lag are blank.

## How can I repeat the checks?

Run the following from the repository root. Start the web app with `npm run dev` for the HTTP checks. Use a clean local session and let each suite finish before starting the next.

```sh
npx tsx scripts/engineering-uat.ts
npx tsx scripts/living-city-uat.ts
node scripts/world-uat.mjs http://localhost:3000
python scripts/panel-uat.py http://localhost:3000
node scripts/city-stream-uat.mjs http://localhost:3000
node scripts/shared-uat.mjs http://localhost:3000
node scripts/realtime-uat.mjs http://localhost:3000
node scripts/ride-uat.mjs http://localhost:3000
python scripts/mobile-ride-uat.py http://localhost:3000
python scripts/interview-uat.py http://localhost:3000
python scripts/availability-uat.py http://localhost:3000
```

The mobile browser suite uses Python Playwright with Chromium. It checks five touch viewport sizes, the menu, the expandable sheet, booking, PIN entry, camera controls and sandbox checkout. Allow a little over a minute for a full cab ride.

The interview test opens the Control Room at a mobile viewport, runs all six isolated exercises and steps through the full tour. The availability test interrupts the first stream, checks recovery from polling, then compares the map routes with the driver table and cancels the test ride. The city stream test uses two subscribers, races two requests and checks that the winner releases the driver.

The [passenger guide](PASSENGER_DRIVER_DEMO.md) covers fare inputs, detours, pooling, accelerated travel and sandbox receipts. [Living City](LIVING_CITY.md) describes the sector forecast and driver states.

## How do I test the streaming services?

Follow the [local stack guide](../../platform/README.md). The [architecture and measurements](../architecture/STREAMING.md) describe the persistence, replay and fanout checks.
