# X1 passenger and engineering stories

[Try the guided tour](https://x1-kashmir.vercel.app/engineering/tour) or [repeat the checks](ENGINEERING.md). The 100-person background simulation defaults to 1× and each visitor booking takes 30 seconds for pickup and 30 seconds for the ride.

## Which features can I try?

| Feature | Demo status | What the checks cover |
| --- | --- | --- |
| [Passenger dispatch](https://x1-kashmir.vercel.app/) | Complete for the demo | Two subscribers see a driver reserved and released. Only one request wins. Shared stops, reroutes, surge, forecasts, positioning and sandbox receipt recovery work. A shared checkpoint restores the road layout, fleet, waiting passengers and scenario on join and resume. |
| [Living City](LIVING_CITY.md) | Complete for the simulation | All four vehicle types, time of day, weather, signals, event demand, hub queues, cancellations, breaks, charging and driver earnings. Open Outlook for forecast and pickup accuracy. |
| [Engineering Control Room](https://x1-kashmir.vercel.app/engineering) | Partial | Journey and availability samples come from the responding instance. All six failure exercises run locally. The local pipeline measures synthetic GPS age and PostgreSQL ingestion lag. Hosted pipeline monitoring requires a gateway. The Redis panel requires a configured cache and traffic. |
| Dispatch Inspector | Complete for the demo | Book a ride and expand **Why this driver?** to compare route estimates, ratings and decisions. An exact request has one driver. |
| [Interview Mode](https://x1-kashmir.vercel.app/engineering/tour) | Complete for the demo | Eight chapters, H3 discovery, ranking, detour, approval retry and a timed event history. This replay uses a separate synthetic trip. |

### What changed after the initial stories?

- [Shared availability and telemetry · #38](https://github.com/0xMudit/x1-realtime-tracking/issues/38) streams occupied IDs, falls back to polling and reconnects. The browser test interrupts the first stream and checks recovery.
- [Pooled stops and ETA measurement · #39](https://github.com/0xMudit/x1-realtime-tracking/issues/39) selects compatible riders and reports predicted versus actual pickup times. The accuracy calculation excludes fixed-duration visitor bookings.

### What remains?

[Shared city · #30](https://github.com/0xMudit/x1-realtime-tracking/issues/30) now shares routes and simulation checkpoints every ten seconds. See [the tests and architecture](../architecture/STREAMING.md).

[Control room · #35](https://github.com/0xMudit/x1-realtime-tracking/issues/35) still needs managed hosting and cross-instance aggregation for web handler counts. The local Kafka, Redis and PostgreSQL pipeline reports shared fleet metrics. The deployed version shows disconnected services explicitly.

## [Share a city and prevent competing bookings](https://github.com/0xMudit/x1-realtime-tracking/issues/30)

As a passenger I want to see the same available vehicles as another visitor in my area.

- Synchronize a common simulation start and fleet for nearby pickups. Surface occupied IDs without publishing passenger coordinates.
- Race two bookings for one driver. Exactly one wins. Rejection, cancellation, completion and expiry free inventory safely.

## [Price and dispatch a passenger ride using live conditions](https://github.com/0xMudit/x1-realtime-tracking/issues/31)

As a rider I want a reproducible quote and a fast pickup.

- Rank up to ten routed candidates, show neighborhood pressure and rain adjustments and lock the accepted price.
- Offer a discounted pooled cab with a synthetic co-rider and show boarding and alighting. Compare the original arrival estimate with actual elapsed time.

## [Forecast demand and reposition available drivers](https://github.com/0xMudit/x1-realtime-tracking/issues/32)

As a dispatcher I want to see where demand will exceed supply.

- Forecast requests for the next 15 minutes from recent local arrivals. Show supply, forecast and multiplier per zone.
- Move eligible empty vehicles along existing streets toward unmet demand. Preserve the user's choice and active bookings.

## [Reroute around a closure and reconcile a missing payment response](https://github.com/0xMudit/x1-realtime-tracking/issues/33)

As a passenger I want to finish my trip when the unexpected happens.

- Block a road ahead, route around it and preserve fare. Explain if no valid alternative exists.
- Model a lost payment acknowledgement and recover the original sandbox receipt once, including on retry.

## [Simulate a day in the city and driver economics](https://github.com/0xMudit/x1-realtime-tracking/issues/34)

As a fleet operator I want visible traffic, rider and driver behavior.

- Add day and night, rain, signals, station and airport queues, stadium and concert demand, ambulance and construction slowdowns and impatient riders.
- Show break, fuel and EV charging cycles with charge levels, costs, earnings and profit. Background traffic runs at 1×. All visitor bookings get 30 seconds per leg.

## [Measure the system in an Engineering Control Room](https://github.com/0xMudit/x1-realtime-tracking/issues/35)

As an interviewer I want to see what was measured and reproduce failures.

- Provide /engineering with throughput, percentiles, sessions, freshness, lag, writes, misses, duplicates, Redis hits and cost provenance.
- Run disconnect, delayed GPS, payment replay, reconnect and Redis outage exercises. Process 10,000 isolated requests without load on production.

## [Explain the winning driver on the booking map](https://github.com/0xMudit/x1-realtime-tracking/issues/36)

As a passenger I want to know why this driver won.

- Expand a comparison of distance, road ETA, synthetic rating, winner and decision reason for each candidate.
- Overlay candidate routes on the real map. Keep exact requests distinct from automatic picks and handle sparse supply.

## [Guide visitors through a 90-second interview demo](https://github.com/0xMudit/x1-realtime-tracking/issues/37)

As a recruiter I want a single entry point that demonstrates the system.

- Launch Watch X1 in action from navigation. Show the city, booking, H3 discovery, selection, disruption, reroute, retry and a timeline with measured timings.
- Make the tour repeatable, pausable and independent from a visitor's active ride. Use only synthetic places and payments.
