# X1 passenger and engineering stories

Build in order. Each story includes two acceptance checks. The 100-person background simulation defaults to 1× and visitor pickup and ride legs stay at 4×.

## 1. Share a city and prevent competing bookings

As a passenger I want to see the same available vehicles as another visitor in my area.

- Synchronize a common simulation start and fleet for nearby pickups. Surface occupied IDs without publishing passenger coordinates.
- Race two bookings for one driver. Exactly one wins. Rejection, cancellation, completion and expiry free inventory safely.

## 2. Price and dispatch a passenger ride using live conditions

As a rider I want a reproducible quote and a fast pickup.

- Rank up to ten routed candidates, show neighborhood pressure and rain adjustments and lock the accepted price.
- Offer a discounted pooled cab with a synthetic co-rider and show boarding and alighting. Compare the original arrival estimate with actual elapsed time.

## 3. Forecast demand and reposition available drivers

As a dispatcher I want to see where demand will exceed supply.

- Forecast requests for the next 15 minutes from recent local arrivals. Show supply, forecast and multiplier per zone.
- Move eligible empty vehicles along existing streets toward unmet demand. Preserve the user's choice and active bookings.

## 4. Reroute around a closure and reconcile a missing payment response

As a passenger I want to finish my trip when the unexpected happens.

- Block a road ahead, route around it and preserve fare. Explain if no valid alternative exists.
- Model a lost payment acknowledgement and recover the original sandbox receipt once, including on retry.

## 5. Simulate a day in the city and driver economics

As a fleet operator I want visible traffic, rider and driver behavior.

- Add day and night, rain, signals, station and airport queues, stadium and concert demand, ambulance and construction slowdowns and impatient riders.
- Show break, fuel and EV charging cycles with charge levels, costs, earnings and profit. Background 1×, user legs 4×.

## 6. Measure the system in an Engineering Control Room

As an interviewer I want to see what was measured and reproduce failures.

- Provide /engineering with throughput, percentiles, sessions, freshness, lag, writes, misses, duplicates, Redis hits and cost provenance.
- Run disconnect, delayed GPS, payment replay, reconnect and Redis outage exercises. Process 10,000 isolated requests without load on production.

## 7. Explain the winning driver on the booking map

As a passenger I want to know why this driver won.

- Expand a comparison of distance, road ETA, synthetic rating, winner and decision reason for each candidate.
- Overlay candidate routes on the real map. Keep exact requests distinct from automatic picks and handle sparse supply.

## 8. Guide visitors through a 90-second interview demo

As a recruiter I want a single entry point that demonstrates the system.

- Launch Watch X1 in action from navigation. Show the city, booking, H3 discovery, selection, disruption, reroute, retry and a timeline with measured timings.
- Make the tour repeatable, pausable and independent from a visitor's active ride. Use only synthetic places and payments.
