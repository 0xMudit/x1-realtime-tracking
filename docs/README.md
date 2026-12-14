# X1 Kashmir documentation

This index separates the working demo, implemented API behavior, design proposals, and research notes. Start with the area that answers your question, then follow the linked detail.

## I want to…

| Question | Read |
| --- | --- |
| See the product quickly | [Live dashboard](https://x1-kashmir.vercel.app) · [Passenger and driver ride demo](https://x1-kashmir.vercel.app/demo) |
| Walk through the demo in an interview | [Two-minute demo runbook](demo/README.md) |
| Understand how the passenger booking flow works | [Passenger and driver demo](demo/PASSENGER_DRIVER_DEMO.md) |
| Follow a location update through the system | [Event lifecycle diagram](images/event-lifecycle.svg) and [architecture overview](images/architecture.svg) |
| See what is built versus proposed | [Architecture and scale design](architecture/CAPACITY_AND_SCALE.md) and [README implementation boundary](../README.md#what-is-implemented-and-what-is-proposed) |
| Review the API's design choices | [Architecture decision records](adr/) and the [Go API source](../cmd/x1/) |
| Understand location event identity, ordering, and device handoff | [ADR 0002: location event contract](adr/0002-location-event-identity-and-ordering.md) |
| Understand the synthetic Delhi fleet | [Delhi fleet simulation](architecture/DELHI_FLEET_SIMULATION.md) |
| Understand location, geocoding, and routing | [Location-aware fleet design](architecture/LOCATION_AWARE_FLEET.md) |
| Review workload formulas and scale risks | [Capacity and scale design](architecture/CAPACITY_AND_SCALE.md) |
| Run a reproducible Go service load test | [Benchmark methodology and smoke result](benchmarking/BASELINE.md) |
| Read the research basis | [Research and design brief](RESEARCH_AND_DESIGN.md) |
| Help contribute | [Contributing](../CONTRIBUTING.md) · [Code of Conduct](../CODE_OF_CONDUCT.md) · [Security](../SECURITY.md) |

## Product screenshots

| View | Screenshot |
| --- | --- |
| Live fleet | [Open dashboard screenshot](images/live-fleet-dashboard.png) |
| Capacity model | [Open capacity lab screenshot](images/capacity-lab.png) |
| Architecture page | [Open architecture screenshot](images/architecture-page.png) |

## What should I know before reading the architecture?

X1 contains three different levels of evidence:

1. **Working code:** the Go service validates location events, deduplicates event IDs, enforces per-device sequence ordering, keeps latest state in memory, and sends snapshot-plus-live SSE.
2. **Synthetic product demo:** the browser map, ride lifecycle, vehicle movement, notifications, demand heat, and failure scenarios are illustrative and do not represent real drivers, customers, dispatch, payments, or API telemetry.
3. **Proposed scale-out design:** diagrams and capacity controls describe hypotheses and planning arithmetic. Kafka, Redis, PostgreSQL, H3 indexing, multi-region behavior, and one-million-trip capacity are not deployed or benchmarked by this repository.

Every diagram and panel should be interpreted using these evidence boundaries. The architecture docs describe what would need to be built and measured next; they are not claims about a production ride-hailing company’s private systems.
