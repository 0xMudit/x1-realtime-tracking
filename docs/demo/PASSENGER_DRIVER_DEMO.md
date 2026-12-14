# Passenger and driver ride demo

## What is this?

`/demo` is an interactive, browser-local ride lifecycle for X1 Kashmir. It connects three perspectives—passenger, driver, and fleet operations—to the same synthetic booking state. The main live-tracking dashboard remains available at `/`.

## How do I try it?

1. Open [the ride demo](https://x1-kashmir.vercel.app/demo) and continue as a guest. No account is required.
2. Enter a pickup and destination. Place suggestions come from Photon; the map tries OSRM for road geometry and uses a local illustrative route if the routing service is unavailable.
3. Select a cab, auto, or bike and confirm. X1 assigns a synthetic driver profile, portrait, registration, fare estimate, and approaching vehicle.
4. Switch to **Driver** in the left navigation and mark arrival, or let the short demonstration arrival timer complete.
5. Return to **Passenger** and explicitly start the ride. The vehicle marker moves along the displayed route. At arrival, review the illustrative fare and complete the simulated checkout.
6. Open **Fleet operations** at any point to inspect the shared trip state, nearby synthetic supply, and demand layer.

The passenger is shown standing at the pickup from the start; after booking, the map and trip card make the waiting state explicit while the assigned vehicle approaches.

## What is represented on the map?

- 30 synthetic nearby supply markers and a 15 km service-radius guide.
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

Passenger and driver controls share state in the same browser tab. This makes the lifecycle easy to demo without a second account or a backend. The wallet option requests an EVM account and a `personal_sign` consent message to identify a local demo session; the signature is not verified by a server and must not be treated as production authentication.

## What is intentionally not production behavior?

This prototype has no dispatch backend, live GPS, authenticated customer or driver accounts, server-persisted trip, payment gateway, fare guarantee, notification delivery, driver identity verification, or operational fleet console. Portraits are random synthetic profiles, payment is a checkout interaction only, and all status transitions live in browser memory. The heat layer is explicitly illustrative. Production work would require server-side identity and wallet-signature verification, authorization, durable trip state, payment-provider integration, privacy/retention controls, and real supply-demand signals.
