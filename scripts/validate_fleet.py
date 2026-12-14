"""Offline acceptance checks for the checked-in Delhi vehicle and route cache."""
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
profiles = json.loads((ROOT / "components/fleet-profiles.json").read_text(encoding="utf-8"))
routes = json.loads((ROOT / "components/delhi-fleet-routes.json").read_text(encoding="utf-8"))
assert len(profiles) == 30, f"expected 30 vehicles, got {len(profiles)}"
assert len({v["id"] for v in profiles}) == 30, "vehicle IDs must be unique"
assert Counter(v["type"] for v in profiles) == {"cab": 5, "auto": 5, "bus": 5, "bike": 15}
assert len({v["nominalSpeedKmh"] for v in profiles}) == 30, "nominal speeds must be distinct"
assert len({v["origin"] for v in profiles}) == 30 and len({v["destination"] for v in profiles}) == 30
sector_counts = Counter(v["sector"] for v in profiles)
assert len(sector_counts) == 5 and set(sector_counts.values()) == {6}, sector_counts
for sector in sector_counts:
    assert Counter(v["type"] for v in profiles if v["sector"] == sector) == {"cab": 1, "auto": 1, "bus": 1, "bike": 3}, sector
assert set(routes) == {v["id"] for v in profiles}, "every vehicle must have exactly one route"
od = {(v["origin"], v["destination"]) for v in profiles}
assert len(od) == 30, "origin-destination name pairs must be unique"
bounds = (28.40, 28.92, 76.82, 77.38)
for v in profiles:
    route = routes[v["id"]]
    coords = route["coordinates"]
    assert len(coords) >= 2, f"{v['id']} route needs at least 2 road points"
    assert route["distanceMeters"] > 0, f"{v['id']} route distance must be positive"
    assert route["distanceMeters"] <= 15_000, f"{v['id']} route exceeds the local-trip distance guardrail"
    for lon, lat in coords:
        assert bounds[0] <= lat <= bounds[1] and bounds[2] <= lon <= bounds[3], f"{v['id']} route leaves the Delhi demo bounds"
    assert route["source"].startswith("OSRM"), f"{v['id']} is not a road-router result"
    assert route["originMatch"] and route["destinationMatch"], f"{v['id']} must retain geocoder match provenance"
segments = Counter(
    (tuple(round(value, 4) for value in start), tuple(round(value, 4) for value in end))
    for route in routes.values()
    for start, end in zip(route["coordinates"], route["coordinates"][1:])
)
shared = sum(count - 1 for count in segments.values() if count > 1)
print(f"PASS: {len(profiles)} vehicles, distinct profiles, 5 balanced sectors, 30 local road routes, Delhi-bounds validation; {shared} shared quantized directed segments")
