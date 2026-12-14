# Location-aware fleet placement and pickup dispatch

## What happens when the ride demo opens?

On first load of `/demo`, the browser asks for location permission. If granted, X1 pins the current coordinate as pickup and deterministically places 30 synthetic vehicles within a 20 km service disk. If permission is denied or unavailable, the demo keeps Connaught Place, Delhi as the fallback pickup. A visitor can replace pickup with a place search at any time.

The map shows the 20 km service boundary, vehicle-class markers, illustrative demand heat cells, and a passenger waiting at pickup. The fleet composition is five cabs, five autos, five buses, and fifteen bikes. The marker positions are generated locally from a stable profile list and a golden-angle spiral; they are fictional supply, not live driver locations.

## How does destination eligibility work?

Photon provides place suggestions; a small built-in Delhi landmark index appears immediately and remains available if Photon is slow or unavailable. For each destination suggestion the UI calculates straight-line distance from pickup with the Haversine formula, displays that distance, and disables results beyond 20 km. The booking handler repeats the check after resolving manually typed text, so the UI cannot be bypassed by submitting a far-away place. The 20 km rule is a demo product constraint on pickup-to-drop-off distance; it is distinct from routed road distance, which is usually longer.

## How are a vehicle and ETA selected?

Each ride offer shows the number of synthetic vehicles in that class and a nominal pickup ETA. When a passenger confirms an offer, the demo picks the closest generated vehicle of that class, removes its stationary fleet marker, and animates it toward pickup. The passenger must explicitly start the ride after arrival before the assigned marker travels to the destination.

This is deterministic synthetic matching, not a dispatch service. It has no real availability, driver shifts, vehicle constraints, cancellation behavior, marketplace competition, traffic, or fairness policy. Pickup ETA uses straight-line distance and a simple class-specific nominal speed with an adjustment factor; it is not a traffic-aware ETA or service commitment.

## Where does route geometry and fare distance come from?

After a valid pickup/destination pair exists, the browser requests one route from the public OSRM demo endpoint. The returned road distance and nominal duration feed the fare estimate, and route geometry drives the ride animation. A local bent-line and distance factor are used while routing is pending or if routing fails. No route request runs during animation ticks.

The fare is an illustrative X1 model with configured base fare, distance charge, time charge, a small synthetic local-supply adjustment, and booking fee. Taxes and tolls are explicitly shown as zero because they are not modeled. These are not actual Uber rates or Uber's private formula. Public Uber materials describe expected time and distance and relevant local factors, but do not expose all proprietary weights or city price tables. See the [passenger and driver demo guide](../demo/PASSENGER_DRIVER_DEMO.md) for citations and caveats.

## What data leaves the browser?

If permission is granted, the precise browser coordinate is used to place the map. When a place is searched, the place text is sent to Photon. When a trip route is requested, pickup and destination coordinates are sent to the public OSRM demo service; OpenStreetMap tiles load from its tile service. No coordinate or trip is persisted by X1. Do not enter sensitive addresses into this public demo.

Photon's public demo and OSRM public demo are best-effort community services, not contracted production APIs. They can be throttled, unavailable, or change. A real product should use approved or self-hosted geo services, server-side rate limiting, location minimization and retention controls, and clear provider disclosure. References: [Photon demo guidance](https://github.com/komoot/photon#demo-server), [OSRM HTTP API](https://project-osrm.org/docs/v26.4.0/http), and [browser geolocation permissions](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation).

## What are the known limits?

- Browser geolocation requires HTTPS and explicit user permission. Coordinates can be imprecise or unavailable.
- Place search can return ambiguous results; include the city or neighborhood when needed.
- Public routing can fail; fallback geometry and estimates are illustrative.
- Fleet points are spread geometrically, not snapped to a road network before display. They are not collision-free or guaranteed to represent legal stopping positions.
- Availability, dispatch, price factors, ETA, lifecycle notifications, demand heat, and movement are synthetic. No real rider, driver, payment, or location data is persisted by X1.
