"""Build the checked-in synthetic fleet route cache from OSM services.

Uses public Nominatim and OSRM demo endpoints conservatively (one request per
second per service). Failed geocoding/routing is fatal; this script never
substitutes straight lines or generated geometry.
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROFILES = ROOT / "components" / "fleet-profiles.json"
OUTPUT = ROOT / "components" / "delhi-fleet-routes.json"
USER_AGENT = "X1KashmirSyntheticDemo/0.3 (https://github.com/0xMudit/x1-realtime-tracking)"
BOUNDS = (28.40, 28.92, 76.82, 77.38)  # lat min/max, lon min/max; Delhi NCR demo boundary
ALIASES = {"Bakoli": "Bankoli"}  # OSM maps the supplied local name under this spelling.


def get_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=35) as response:
        return json.load(response)


def geocode(query, area):
    lookup_name = ALIASES.get(query, query)
    contextual_query = f"{lookup_name}, {area}, Delhi, India"
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": contextual_query, "format": "jsonv2", "limit": 1}
    )
    results = get_json(url)
    if results:
        point = [float(results[0]["lon"]), float(results[0]["lat"])]
        match = results[0].get("display_name", "")
    else:
        # Some informal landmarks are mapped as locality polygons rather than
        # searchable POIs. Photon is also OSM-backed and returns the named area.
        fallback = "https://photon.komoot.io/api/?" + urllib.parse.urlencode(
            {"q": contextual_query, "limit": 1}
        )
        features = get_json(fallback).get("features", [])
        if not features:
            fallback = "https://photon.komoot.io/api/?" + urllib.parse.urlencode(
                {"q": query + ", Delhi, India", "limit": 1}
            )
            features = get_json(fallback).get("features", [])
        if not features:
            raise RuntimeError(f"Nominatim and Photon returned no match for {query} in {area}")
        point = features[0]["geometry"]["coordinates"]
        match = ", ".join(filter(None, [features[0]["properties"].get("name"), features[0]["properties"].get("county"), "Delhi, India"]))
        if area.lower() not in match.lower() and lookup_name.lower() not in match.lower():
            # A contextual search can rank an unrelated Delhi POI first. Prefer
            # an exact city-level match when the contextual hit ignored both
            # the endpoint and its operating area.
            generic = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
                {"q": lookup_name + ", Delhi, India", "format": "jsonv2", "limit": 1}
            )
            exact = get_json(generic)
            if exact:
                point = [float(exact[0]["lon"]), float(exact[0]["lat"])]
                match = exact[0].get("display_name", "")
            else:
                time.sleep(1.05)
                generic_photon = "https://photon.komoot.io/api/?" + urllib.parse.urlencode(
                    {"q": lookup_name + ", Delhi, India", "limit": 1}
                )
                exact_features = get_json(generic_photon).get("features", [])
                if exact_features:
                    point = exact_features[0]["geometry"]["coordinates"]
                    props = exact_features[0]["properties"]
                    match = ", ".join(filter(None, [props.get("name"), props.get("district"), props.get("county"), "Delhi, India"]))
        time.sleep(1.05)
    if not valid_point(point):
        raise RuntimeError(f"Geocoder returned a point outside the Delhi demo boundary: {query} -> {point}")
    return {"point": point, "matchedName": match}


def valid_point(point):
    lon, lat = point
    return BOUNDS[0] <= lat <= BOUNDS[1] and BOUNDS[2] <= lon <= BOUNDS[3]


def main():
    profiles = json.loads(PROFILES.read_text(encoding="utf-8"))
    previous = json.loads(OUTPUT.read_text(encoding="utf-8")) if OUTPUT.exists() else {}
    results = {}
    geocode_cache = {}
    for vehicle in profiles:
        origin, destination = vehicle["origin"], vehicle["destination"]
        for place in (origin, destination):
            if place not in geocode_cache:
                print(f"Geocoding {place}…", flush=True)
                geocode_cache[place] = geocode(place, vehicle["area"])
                time.sleep(1.05)
        start = geocode_cache[origin]["point"]
        end = geocode_cache[destination]["point"]
        url = "https://router.project-osrm.org/route/v1/driving/" + ";".join(
            f"{lon:.7f},{lat:.7f}" for lon, lat in (start, end)
        ) + "?overview=full&geometries=geojson&steps=false"
        cached = previous.get(vehicle["id"])
        if cached and cached.get("origin") == start and cached.get("destination") == end:
            results[vehicle["id"]] = cached
            print(f"Using cached road route {vehicle['id']}", flush=True)
            continue
        print(f"Routing {vehicle['id']}…", flush=True)
        payload = get_json(url)
        if payload.get("code") != "Ok" or not payload.get("routes"):
            raise RuntimeError(f"OSRM could not route {vehicle['id']}: {payload.get('code')} {payload.get('message', '')}")
        route = payload["routes"][0]
        geometry = route["geometry"]["coordinates"]
        if len(geometry) < 2 or any(not valid_point(p) for p in geometry):
            raise RuntimeError(f"OSRM returned invalid/out-of-bound route geometry for {vehicle['id']}")
        results[vehicle["id"]] = {
            "origin": start,
            "destination": end,
            "originMatch": geocode_cache[origin]["matchedName"],
            "destinationMatch": geocode_cache[destination]["matchedName"],
            "distanceMeters": round(route["distance"], 1),
            "durationSeconds": round(route["duration"], 1),
            "coordinates": geometry,
            "source": "OSRM public demo; OpenStreetMap road graph",
        }
        OUTPUT.write_text(json.dumps({**previous, **results}, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        time.sleep(1.05)
    OUTPUT.write_text(json.dumps(results, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    segments = {}
    for route in results.values():
        coords = route["coordinates"]
        for a, b in zip(coords, coords[1:]):
            key = (tuple(round(v, 4) for v in a), tuple(round(v, 4) for v in b))
            segments[key] = segments.get(key, 0) + 1
    shared = sum(count - 1 for count in segments.values() if count > 1)
    print(f"Wrote {len(results)} validated routes. Shared quantized segments: {shared} (diagnostic; overlaps are documented, not hidden).")


if __name__ == "__main__":
    main()
