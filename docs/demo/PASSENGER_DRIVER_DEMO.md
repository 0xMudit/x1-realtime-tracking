# Passenger and driver ride demo

## What is this?

`/demo` is an interactive, browser-local ride lifecycle for X1 Kashmir. It connects three perspectives—passenger, driver, and fleet operations—to the same synthetic booking state. The main live-tracking dashboard remains available at `/`.

## How do I try it?

1. Open [the ride demo](https://x1-kashmir.vercel.app/demo). The browser asks for location permission. Allow it to pin your current pickup, or deny it and use the Delhi default. You can also search for a pickup manually. No account is required.
2. Enter a destination within 20 km straight-line distance of pickup. Autocomplete shows the distance and disables out-of-radius destinations. A built-in Delhi place index keeps common demo destinations searchable if Photon is slow or unavailable; other places use Photon. The map requests OSRM road geometry and uses a local illustrative route if routing is unavailable.
3. Compare cab, auto, shuttle bus, and bike offers. Each shows synthetic nearby supply, a nominal pickup estimate, and an X1 fare estimate. Confirm one to match a synthetic driver profile, portrait, registration, fare estimate, and approaching vehicle.
4. Switch to **Driver** in the left navigation and mark arrival, or let the short demonstration arrival timer complete.
5. Return to **Passenger** and explicitly start the ride. The vehicle marker moves along the displayed route. At arrival, review the illustrative fare and complete the simulated checkout.
6. Open **Fleet operations** at any point to inspect the shared trip state, nearby synthetic supply, and demand layer.

The passenger is shown standing at the pickup from the start; after booking, the map and trip card make the waiting state explicit while the assigned vehicle approaches.

## What is represented on the map?

- 30 deterministically distributed synthetic supply markers within a 20 km pickup-centered disk and a matching service-radius guide. There are 5 cabs, 5 autos, 5 buses, and 15 bikes.
- Six layered, colored request-demand cells. Their intensity and request counts are illustrative UI data, not observed demand or a model output.
- A passenger pickup pin, assigned vehicle, destination, and route as the lifecycle progresses.
- Dark OpenStreetMap tiles with map attribution. Photon and the public OSRM demo endpoint are best-effort third-party services.

## How does the lifecycle work?

```text
Guest / signed wallet session
    → choose pickup + destination + vehicle
    → synthetic driver assignment
    → approach simulation / driver marks arrival
    → passenger starts ride
    → route progress simulation
    → destination reached
    → simulated checkout + receipt
```

Passenger and driver controls share state in the same browser tab. Matching selects the nearest synthetic vehicle of the chosen class; there is no real-time availability check or dispatch backend. The wallet option requests an EVM account and a `personal_sign` consent message to identify a local demo session; the signature is not verified by a server and must not be treated as production authentication.

## How is the fare estimated?

The X1 quote is an illustrative product model, not Uber's actual formula or city pricing. It uses a locally configured base fare, estimated road distance, estimated duration, a small synthetic local-supply adjustment, and a booking fee. The displayed estimate currently sets tolls and taxes to zero because those inputs are not modeled. Road distance and duration come from the best-effort OSRM route when available; otherwise the UI labels the local estimate. Pickup ETA uses straight-line distance with a simple nominal-speed factor, not a traffic-aware ETA.

Uber publicly describes upfront pricing using expected time and distance and relevant local factors such as traffic, demand, fees, and tolls. Its exact private model and current local price tables are not public. X1 borrows the broad categories as a learning exercise and does not claim to reproduce Uber pricing. See [Uber India: Know your fares](https://www.uber.com/in/en/blog/know-your-fares-5/), [Uber upfront pricing](https://www.uber.com/us/en/ride/how-it-works/upfront-pricing/), and [Uber's algorithmic transparency report](https://tb-static.uber.com/prod/uber-static/uber-sites/_pdf/ai-on-uber/US-Algorithmic-Transparency-2026.pdf).

## What is intentionally not production behavior?

This prototype has no dispatch backend, continuous live GPS, authenticated customer or driver accounts, server-persisted trip, payment gateway, fare guarantee, notification delivery, driver identity verification, or operational fleet console. Geolocation is requested only in the browser for the pickup pin; the selected pickup and destination coordinates are sent to the public OSRM demo endpoint for route estimates, and typed place searches go to Photon. OSM map tiles load in the browser. Portraits are random synthetic profiles, payment is a checkout interaction only, and all status transitions live in browser memory. The heat layer is explicitly illustrative. Production work would require approved or self-hosted geo providers, server-side identity and wallet-signature verification, authorization, durable trip state, payment-provider integration, privacy/retention controls, traffic-aware routing, and real supply-demand signals.
