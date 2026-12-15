# What happens while you book a ride?

[Open Living City](https://x1-kashmir.vercel.app/). Choose a pickup or use the Delhi fallback. Once the street circuits load, 100 synthetic passengers request rides from the same 100 vehicles you see in Ride Demo. The city starts with rides underway. A 145-second warmup and shared checkpoints give nearby visitors a common starting point. It advances at 1× while the tab is visible. The server gives each user-booked vehicle 30 seconds to reach pickup and 30 seconds to reach the destination after the ride starts.

## How do I take a ride?

1. Tap a green vehicle to select a driver, or enter a destination and choose a ride type for automatic matching.
2. Confirm the fare and book. Watch your driver approach while other passengers continue travelling.
3. At pickup, enter the demo PIN shown in your passenger panel. Start the ride and follow your vehicle on the map.
4. Try a declined sandbox payment, retry it and leave a rating. No money moves. The receipt includes route replay and a test refund.
5. Select **Book another ride** to return to the city.

The [guest guide](PASSENGER_DRIVER_DEMO.md) covers optional manual dispatch and the driver handoff.

## What should I watch?

Open **Living City** on the map or in **Fleet operations**. Choose a vehicle event to follow its driver. Nearby waiting passengers merge when they would overlap at the current zoom. Their requests determine demand shading.

| Map cue | Meaning |
| --- | --- |
| Green | Available for guest selection |
| Blue | Approaching pickup or boarding |
| Amber | Carrying passengers |
| Purple | Drop-off, sandbox payment or retry |
| Dimmed | Offline, stale GPS or unavailable for direct selection |

The operations panel reports simulated activity. Guest payments use the booking API and have their own receipts. The passenger count includes people between trips. Shared seats count individually.

## How can I run an experiment?

- **Scenarios** changes demand, weather, congestion, driver availability, GPS reception, cancellations or payment declines. Names such as airport and station describe synthetic demand patterns on local roads.
- **Road ETA** compares forward distance along a loop and modeled driver speeds. **Air distance** chooses by straight-line separation. Estimated time saved compares the chosen driver with the nearest at each accepted match.
- **Replay** retains snapshots for up to five simulated minutes. The simulation continues while you inspect an earlier snapshot. The 1× to 60× controls affect the background city. Your guest trip keeps its own clock.
- [Rush Hour](RUSH_HOUR.md) offers a separate fixed workload for repeatable comparisons across dispatch policies.

## How does the simulation work?

The [engine](../../shared/living-city.ts) uses a seeded sequence of choices for requests, fare sensitivity, wait limits, refusals and retries. Some passengers share a cab or shuttle. Shuttles settle individual fares at successive stops. Each assignment stays on one directed OSRM road loop. Rain and congestion change speed. A GPS outage holds the last known fix while the trip continues.

The [controller](../../components/use-city.ts) checks the full guest shortlist before reserving drivers. A failed claim leaves the other drivers free. Selection, pending offers and active guest rides hold their drivers out of the simulation. A few nearby vehicles stay available for guests. Once dispatch resolves, unused drivers return to the pool.

Visitors in the same resolution-8 H3 pickup cell share driver reservations. A visible tab subscribes to occupied driver IDs over server-sent events. The server samples every four seconds. If streaming fails the tab polls every six seconds and periodically retries the stream. It never receives another visitor's pickup address or itinerary in this feed. A conditional write to a private inventory record settles conflicting requests. At 1× with road ETA dispatch, browsers refresh a [shared city checkpoint](../architecture/STREAMING.md) every ten seconds and on tab resume. Scenario changes affect the shared zone. Accelerated playback, comparison policies and offline mode run locally.

**Outlook** ranks road sectors by projected requests in the next 15 minutes. The estimate blends the last minute and last five minutes at equal weight, with zero history before startup. One eligible idle driver per under-supplied sector can move to the most recent request along its own loop. The sector indicator is an estimate. Your quote uses waiting groups within 2 km.

Driver earnings cover the current simulation run. Net subtracts modeled energy costs from sandbox fares. The engine tracks EV charge, fuel, driver breaks, weather, traffic signals and day or night. Airport, stadium and railway queues represent synthetic pickup points along the nearby loop. Actual terminal locations may differ.

## How do I verify it?

Run `npx tsx scripts/living-city-uat.ts` after installing dependencies. The [test](../../scripts/living-city-uat.ts) checks deterministic replay, request accounting, guest holds, vehicle types, shared seats, outages and payment recovery on synthetic road fixtures. Run `node scripts/realtime-uat.mjs http://localhost:3000` against a running app to verify a 30-second pickup, a 30-second ride, sandbox payment and rating for cabs, autos, bikes and buses.
