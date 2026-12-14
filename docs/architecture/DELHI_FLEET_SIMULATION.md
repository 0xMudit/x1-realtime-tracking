# Delhi Fleet Simulation

## What does the map demonstrate?

The map shows 30 **synthetic** driver profiles distributed across five Delhi operating sectors. Each sector has one cab, one auto, one bus, and three bikes. IDs and driver profiles are stable; location, speed, progress, sequence, and trip lifecycle are generated in the browser.

| Sector | Vehicles | Coverage examples |
| --- | ---: | --- |
| North & North-West | 6 | Narela, Alipur, Bawana, Burari, Rohini, Kanjhawala |
| West & South-West | 6 | Dwarka, Janakpuri, Najafgarh, Mundka, Nangloi, Rajouri Garden |
| Central Delhi | 6 | Connaught Place, Karol Bagh, Civil Lines, Old Delhi, Paharganj, Chanakyapuri |
| East & North-East | 6 | Mayur Vihar, Laxmi Nagar, Anand Vihar, Shahdara, Yamuna Vihar, Sonia Vihar |
| South & South-East | 6 | Vasant Kunj, Saket, Badarpur, Mehrauli, Greater Kailash, Okhla |

Across the full fleet the type mix is five cabs, five autos, five buses, and fifteen bikes. The profile dataset is [fleet-profiles.json](../../components/fleet-profiles.json); route geometries and geocoder match provenance are in [delhi-fleet-routes.json](../../components/delhi-fleet-routes.json).

## How are route points sourced?

The route cache is built offline with [Nominatim](https://nominatim.org/) and [Photon](https://photon.komoot.io/) geocoding, then the [OSRM public demo router](https://github.com/Project-OSRM/osrm-backend/wiki/Demo-server) over the OpenStreetMap road graph. The request script adds the assigned operating area to ambiguous endpoint searches, uses a Delhi demo bounding box, stores the geocoder matches and router distance/duration, and fails when it cannot geocode or route. It never falls back to a straight line. The supplied destination “Bakoli” is matched to the OSM spelling “Bankoli” in Alipur. See [`scripts/build_fleet_routes.py`](../../scripts/build_fleet_routes.py).

Rebuild manually with `python scripts/build_fleet_routes.py`. It makes external requests and pauses between requests to stay conservative with the public demo endpoints. The application itself only reads the checked-in route cache; it does not geocode or request route geometry during a simulation tick.

## How does simulated movement work?

Each vehicle starts at deterministic route progress from 10% to 90%, derived from its persistent ID. Progress comes from elapsed wall-clock time, the route's cached distance, and the vehicle's nominal speed. A deterministic smooth speed variation and occasional stop are layered over that baseline; heading comes from the current road segment. The client interpolates between road coordinates and updates its render clock four times per second. The simulation can run at 1×, 2×, 5×, or 10×.

At route completion, a vehicle begins a return trip along the same road geometry in reverse. This keeps the marker on the cached route, but it is not a turn-by-turn trip planner and does not claim to model traffic or actual ETA. “Payment done” and delivery/arrival notices are synthetic UI lifecycle events.

## What can I explore in the map?

- Search by vehicle ID, driver, or operating area; filter by type and sector.
- Click a marker to open its synthetic inspection panel and selected route.
- Toggle the selected route, origin and destination, history trail, and density circles.
- Enable follow mode explicitly; normal GPS animation does not pan the map.
- Expand the map to fullscreen; the OpenStreetMap attribution remains visible.
- Change simulation speed without changing the real route cache.

Markers are custom shaded, pseudo-3D top-down SVG illustrations for a cab, auto-rickshaw, bus, and motorcycle. The bus is intentionally longer and taller in the map than the car, with a coach-like window row and marker bounds that keep it centered on its route. All cabs share a metallic silver paint treatment, autos emerald green, buses blue, and bikes amber orange. Each illustration has consistent type color, glossy paint gradients, reflective glass, wheel details, a cast shadow, and a subtle selected halo; all rotate with the road-segment heading. These are vector illustrations rather than 3D-rendered models or live vehicle imagery. At city scale, multiple vehicles may still occupy nearby or shared road coordinates. Marker size and selected styling reduce clutter, but this implementation does not have a clustering or spiderfy algorithm.

## What route overlap remains?

The cache builder compares ordered road segments after rounding coordinates to four decimal places (roughly neighborhood-scale quantization). The checked cache reported **85 shared quantized directed segments**. This is a diagnostic count, not a percentage of exact shared road length; it can miss reverse-direction overlap and merge nearby parallel streets at this coarse resolution. A fresh route rebuild can change the count as public map data and routing profiles change. No alternate-route search is currently run to force route diversity.

Endpoint matching also depends on public OSM tagging and geocoder ranking. Each matched name is retained in the cache so reviewers can spot a questionable match. The bounding-box validation catches routes leaving the configured Delhi demo region, but does not prove that every named POI is the intended entrance, that vehicle access restrictions match a real fleet, or that all intermediate points are in the assigned neighborhood.

## Which numbers are measured?

There are no backend latency, request rate, connected-client, or delivery-rate measurements in the map. Profile fields, movement, sequence numbers, freshness scenario values, trip completion, and failure scenarios are **SYNTHETIC**. Capacity formulas and gateway/partition ratios are **ILLUSTRATIVE**. The Go service has a separate in-memory ingest and SSE path; this browser fleet is not wired into it, and its events do not pass through the Go API.

The route count, geometry, distance, provider match, and offline fleet assertions are derived from the checked-in route cache and dataset. These are reproducible data-validation results, not runtime system performance measurements. Run `python scripts/validate_fleet.py` to check the 30-vehicle balance, route completeness, provenance, and configured geographic bounds.

## What are the production boundaries?

This is a resume and systems-design demonstration. It does not ingest real GPS, authenticate drivers, create customer subscriptions, send payments, persist trip events, or provide live ETA. The public OSRM and geocoder endpoints are used for offline route-cache generation only. OpenStreetMap tiles are still fetched by the browser and are subject to the [community tile usage policy](https://operations.osmfoundation.org/policies/tiles/); the public tile service is not a production SLA. A real deployment should choose a licensed or self-hosted routing and tile service, validate routing restrictions for every vehicle mode, and connect an instrumented stream pipeline before showing measured telemetry.
