# Location-aware fleet placement and pickup dispatch

## What does the map do with a visitor's location?

On first load the browser asks for geolocation permission. If granted, the map centers on that coordinate and places 30 synthetic vehicles in a 15 km service area. If denied, unavailable, or timed out, the checked-in Delhi fleet remains the default. A visitor can open **Trip** to choose a city or enter pickup and destination names.

Submitting a pickup and destination resolves each name once through Photon, then asks OSRM for one batched road tour containing all fleet route waypoints. The client extracts each vehicle's leg or legs from the response and caches the raw route response in `sessionStorage` for the same rounded inputs. No geocoding or route request runs in the simulation tick. On a route-service failure, the UI continues with visibly labeled synthetic fallback paths.

## How are vehicles spread out?

- Fleet start points use a deterministic golden-angle spiral. Radius grows with the square root of the point index, distributing 23 ordinary vehicles through the 15 km service disk rather than concentrating them near its center.
- Seven demo vehicles are reserved near the requested pickup: three cabs, two autos, one bike, and one bus. Their start points sit on a 1.25 km ring, so each is within the requested 2 km pickup radius and markers begin separated around the pickup.
- Those seven routes travel from their assigned start, through the pickup, and on to the entered destination. The other 23 vehicles have separate, short local route legs within the service area.
- Road movement uses OSRM step geometry. The simulation samples by distance along each route; it does not make network requests every frame or tick.
- A 15 km service radius and, for a requested trip, a 2 km pickup radius are drawn on the map. The selected vehicle inspector labels nearby assignment state.

The same 30 stable profile IDs and vehicle-type counts are used in every area; names and driver identities remain fictional. When no pickup/destination pair is supplied, no customer trip is assigned. The default area is Delhi.

## Why batch route work?

The client constructs a single ordered waypoint list and makes one OSRM route request. Per-vehicle route geometry is recovered from the ordered legs; the connector leg between one vehicle's path and the next is deliberately discarded. This trades a single tour calculation for 30 independent route requests and avoids route lookups during animation. The route response is cached per browser session and normalized input coordinates.

The batch is a portfolio-demo optimization, not a dispatch optimizer. It does not compare actual ETA, capacity, vehicle class access, driver shifts, traffic, road closures, or service-level objectives. The nearby set is deterministic and predefined by vehicle class; production dispatch would query live availability and rank candidates by routed ETA, constraints, and marketplace policy.

## What data leaves the browser?

When a visitor allows geolocation, the coordinate is used to place the simulated area and is sent to OSRM to build the route batch. Entered place names are sent to Photon for geocoding; the resulting coordinates are sent to OSRM. The map's OpenStreetMap tiles are also loaded by the browser. The form calls this out before a visitor submits a manual place search. Do not enter sensitive addresses into this public demo.

Photon's public demo and the OSRM public demo are best-effort community services, not contracted production APIs. They can be throttled, unavailable, or change. The app falls back to synthetic paths on route failure, but geocoding failure asks the visitor to retry or use Delhi. A real product should use an approved provider or self-hosted services, enforce server-side rate limits, protect precise location, and apply a retention policy. See [Photon's public instance guidance](https://github.com/komoot/photon#demo-server), [OSRM HTTP API](https://project-osrm.org/docs/v26.4.0/http), and [browser geolocation permissions](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation).

## What are the known limits?

- Browser geolocation requires HTTPS and explicit user permission. Coordinates can be imprecise or unavailable.
- Place matching returns the best first Photon result; there is no autocomplete or disambiguation UI. Include the city in pickup/destination when names are ambiguous.
- A road-routing batch can be large and the public endpoint has no availability guarantee. The cache is session-scoped, so a fresh browser session can make another request.
- Fleet start points are geometrically distributed before snapping to roads. OSRM snaps them to its road graph; the requested radius is a placement constraint, not a guarantee about the length or legality of the route.
- The 7 near-pickup vehicles are synthetic demo assignments, not a matching result for a real customer.
- Markers can still converge on shared road segments or intersections while moving; route geometry is not collision avoidance.
- The route simulation, availability, vehicle assignment, ETA, and lifecycle notifications are synthetic. No customer, driver, payment, or location data is persisted by X1.
