# X1 Kashmir feature catalog

[Live tracking](https://x1-kashmir.vercel.app/) · [Book a demo ride](https://x1-kashmir.vercel.app/demo) · [Acceptance results](UAT.md)

## What can a passenger do?

| Journey | Available features |
| --- | --- |
| Start | Guest access, optional local wallet signature, GPS with permission, saved pickup cookie, manual pickup and Delhi fallback |
| Plan | Nearby autocomplete, Indian railway station lookup, map pins, 20 km service radius, up to two intermediate stops and scheduling within 12 hours |
| Compare | Cab, auto, shuttle and bike offers within 2 km, road distance, estimated duration, supply adjustment and INR fare |
| Book | Automatic match or manual offers, simulated driver portrait and vehicle ID, driver approach, cancellation and pickup PIN |
| Travel | Road-following animation, remaining distance and ETA, live destination change at the locked fare, read-only sharing, simulated contact and safety check-in |
| Finish | Simulated checkout, unique receipt, rating from one to five stars, optional private review, local history of up to 20 rides and clear history |

## What can a driver or observer do?

- The driver console accepts, declines or lets an offer time out. Each offer lasts 60 seconds. An exhausted shortlist ends the request. Drivers can simulate arrival and enter the rider PIN.
- A viewer link follows the assigned driver, itinerary and check-in. It cannot change a trip. The PIN, access keys and written review stay private to the passenger.
- The fleet panel lists synthetic drivers, distances, reserved status and nearby availability. The map attempts 30 road vehicles, hides overlapping markers and toggles an illustrative heat layer. Other fleet motion is local to each browser.
- Guest links expire after 24 hours. The same tab can resume a trip after refresh. The [ride guide](demo/PASSENGER_DRIVER_DEMO.md) explains access, fares and storage.

## What can an engineer inspect?

- The dashboard shows a simulated Delhi fleet of five cabs, five autos, five buses and 15 bikes. Select a vehicle, inspect route, heading, speed and progress, toggle trails, density, endpoints or follow, and use fleet filters, fullscreen and playback speed.
- The failure scenarios and freshness charts illustrate delayed, duplicate and reordered events. Capacity inputs model event rate, fanout, data volume, gateway replicas and partitions. Architecture and industry notes cover ordering, recovery and backpressure.
- The standalone Go tracking service demonstrates event ingestion, sequence validation, deduplication, snapshots and Server-Sent Events. The hosted ride demo uses a separate Next.js API with scoped tokens, conditional writes and time-based transitions.
- [The HTTP acceptance suite](../scripts/ride-uat.mjs) exercises trip state and measures local snapshot reads. The million-trip workload is an illustrative capacity calculation.

## What remains outside this release?

| Story | Boundary |
| --- | --- |
| [#27 Spatial indexing](https://github.com/0xMudit/x1-realtime-tracking/issues/27) | Optional Redis GEO adapter is present. The hosted demo sorts a short, radius-checked candidate list in memory. Managed Redis setup and verification remain open. |
| [#28 Payments](https://github.com/0xMudit/x1-realtime-tracking/issues/28) | No real payment gateway, settlement, refunds or payout processing. |
| [#29 Real dispatch](https://github.com/0xMudit/x1-realtime-tracking/issues/29) | No verified passenger or driver identities, globally exclusive vehicle reservation, real emergency response or production load guarantee. |

The demo uses test vehicles, accelerated time and sample fares. Public geographic services can limit coverage. Use sample landmarks for a portfolio walkthrough.
