# X1 Kashmir feature catalog

[Live tracking](https://x1-kashmir.vercel.app/#live) · [Book a demo ride](https://x1-kashmir.vercel.app/) · [Acceptance results](UAT.md)

## Can I try the engineering features in 90 seconds?

[Watch X1 in action](https://x1-kashmir.vercel.app/engineering/tour) or open the [Engineering Control Room](https://x1-kashmir.vercel.app/engineering). See the [walkthrough, test commands and limitations](demo/ENGINEERING.md).

## What happens in Living City?

[Open the passenger map](https://x1-kashmir.vercel.app/) to ride alongside 100 simulated passengers. Open the [Living City panel](demo/LIVING_CITY.md) for dispatch comparisons, scenarios, trip inspection and five minutes of replay. City traffic starts at 1×. A visitor's cab reaches pickup in 30 seconds and travels for 30 seconds after PIN verification. Other visitor bookings run at 4×.

## What can I test in Rush Hour?

[Simulate local roads within 20 km](https://x1-kashmir.vercel.app/#rush), [run the Delhi sample](https://x1-kashmir.vercel.app/#rush/delhi) or [read the experiment guide](demo/RUSH_HOUR.md). Compare the same 300 synthetic requests with and without pooling and empty cab repositioning. Inspect H3 demand, surge, road ETA assignment, traffic, GPS correction and trip replay. Share the live clock across devices or continue a loaded run offline.

## What can a passenger do?

| Journey | Available features |
| --- | --- |
| Start | Guest access, optional wallet challenge, signature verification and role recovery, GPS with permission, saved pickup cookie, manual pickup and Delhi fallback |
| Plan | Nearby autocomplete, Indian railway station lookup, map pins, citywide destinations, up to two intermediate stops and scheduling within 12 hours |
| Compare | Cab, auto, shuttle and bike offers within 2 km, road distance, estimated duration, supply adjustment and INR fare |
| Book | Select a bright map vehicle by ID or rank drivers within 2 km by pickup time, automatic match or manual offers, simulated driver portrait and vehicle ID, driver approach, cancellation and pickup PIN |
| Travel | Road-following animation, remaining distance and ETA, live destination change at the locked fare, read-only sharing, simulated contact and safety check-in |
| Finish | Sandbox checkout, decline, refund, unique receipt, real-time replay of the final route, rating from one to five stars, optional private review, local history of up to 20 rides and clear history |

## What can a driver or observer do?

- The driver console accepts, declines or lets an offer time out. Each offer lasts 60 seconds. An exhausted shortlist ends the request. Drivers can simulate arrival and enter the rider PIN.
- A viewer link follows the assigned driver, itinerary and check-in. It cannot change a trip. The PIN, access keys and written review stay private to the passenger.
- The fleet panel lists synthetic drivers, distances, reserved status and nearby availability. City view routes up to 100 synthetic vehicles, hides overlapping markers and toggles a heat layer based on waiting passengers. Reservations are shared within a pickup zone. Background movement is computed locally.
- Guest links expire after 24 hours. The same tab can resume a trip after refresh and checks for updates on reconnect. The [ride guide](demo/PASSENGER_DRIVER_DEMO.md) explains access, fares and storage.

## What can an engineer inspect?

- The dashboard shows a simulated Delhi fleet of five cabs, five autos, five buses and 15 bikes. Select a marker or open the vehicle card for speed, heading and route progress. Capacity lab contains the freshness and failure scenarios.
- The failure scenarios and freshness charts illustrate delayed, duplicate and reordered events. Capacity inputs model event rate, fanout, data volume, gateway replicas and partitions. Architecture and industry notes cover ordering, recovery and backpressure.
- The standalone Go tracking service demonstrates event ingestion, sequence validation, deduplication, snapshots and Server-Sent Events. The hosted ride demo uses a separate Next.js API with scoped tokens, conditional writes and time-based transitions.
- [The HTTP acceptance suite](../scripts/ride-uat.mjs) exercises trip state and measures local snapshot reads. The million-trip workload is an illustrative capacity calculation.

## What was added in the sandbox release?

See the [setup and walkthrough](demo/SANDBOX.md) for detailed steps.

| Story | Boundary |
| --- | --- |
| [#27 Spatial indexing](https://github.com/0xMudit/x1-realtime-tracking/issues/27) | Redis 7 GEO and expiry passed local tests. The hosted demo uses its validated local fallback until the managed database is connected. |
| [#28 Payments](https://github.com/0xMudit/x1-realtime-tracking/issues/28) | The X1 sandbox supports approvals, declines and refunds. Stripe test-mode integration needs provider credentials. Live payments are disabled. |
| [#29 Real dispatch](https://github.com/0xMudit/x1-realtime-tracking/issues/29) | Optional signed wallet identities, driver commitments, session recovery and request limits. Legal identity checks and real dispatch remain outside this demo. |

The demo uses test vehicles, real-time playback and sample fares. Public geographic services can limit coverage. Use sample landmarks for a portfolio walkthrough.
