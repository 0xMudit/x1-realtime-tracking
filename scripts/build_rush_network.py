"""Refresh directed Delhi demo links from one batched OSRM route. Geometry © OpenStreetMap contributors."""
import json
from pathlib import Path
from urllib.request import Request, urlopen

# Four rows of neighbourhood pickup hubs, west to east.
hubs = [
    ("Karol Bagh", 28.6517, 77.1900), ("Jhandewalan", 28.6444, 77.1996),
    ("New Delhi Station", 28.6429, 77.2201), ("Ajmeri Gate", 28.6464, 77.2266),
    ("Delhi Gate", 28.6404, 77.2407),
    ("Rajendra Place", 28.642, 77.1778), ("Gole Market", 28.6336, 77.2052),
    ("Connaught Place", 28.6328, 77.2197), ("Barakhamba", 28.6299, 77.2247),
    ("ITO", 28.6287, 77.2410),
    ("Ridge Road", 28.6193, 77.1816), ("North Avenue", 28.6215, 77.2023),
    ("Patel Chowk", 28.6229, 77.2147), ("Janpath", 28.6250, 77.2196),
    ("Pragati Maidan", 28.6152, 77.2438),
    ("Sardar Patel Marg", 28.6017, 77.1861), ("South Block", 28.6084, 77.2068),
    ("Udyog Bhawan", 28.6104, 77.2122), ("India Gate", 28.6129, 77.2295),
    ("National Stadium", 28.6120, 77.2363)
]
adj = {i: [] for i in range(len(hubs))}
for i in adj:
    for j in [i + 1, i + 5]:
        if j < len(hubs) and (j == i + 5 or i // 5 == j // 5):
            adj[i].append(j)
            adj[j].append(i)
# Euler tour requests each directed link exactly once.
stack, tour = [0], []
while stack:
    if adj[stack[-1]]:
        stack.append(adj[stack[-1]].pop())
    else:
        tour.append(stack.pop())
coords = ";".join(f"{hubs[i][2]},{hubs[i][1]}" for i in tour)
url = f"https://router.project-osrm.org/route/v1/driving/{coords}?overview=false&steps=true&geometries=geojson&continue_straight=false"
req = Request(url, headers={"User-Agent": "X1KashmirSyntheticDemo/0.4 (https://github.com/0xMudit/x1-realtime-tracking)"})
with urlopen(req, timeout=50) as res:
    data = json.load(res)
links, nodes = [], [None] * len(hubs)
for i, leg in enumerate(data["routes"][0]["legs"]):
    a, b = tour[i:i+2]
    points = []
    for step in leg["steps"]:
        for lon, lat in step["geometry"]["coordinates"]:
            if not points or [lat, lon] != points[-1]:
                points.append([lat, lon])
    assert len(points)>1 and leg["duration"]>0
    for node, point in [(a, points[0]), (b, points[-1])]:
        if nodes[node]:
            # Repeated snaps can land on opposite sides of a divided road.
            previous = nodes[node]["point"]
            assert sum((x-y)**2 for x,y in zip(previous, point)) < .0003**2, (node, previous, point)
            point[:] = previous
        nodes[node] = {"name": hubs[node][0], "point": point}
    links.append(dict(a=a,b=b,km=leg["distance"]/1000,seconds=leg["duration"],points=points))
assert len(links)==62
output = Path(__file__).resolve().parents[1] / "shared" / "rush-network.json"
output.write_text(json.dumps(dict(nodes=nodes,links=links),separators=(",",":"))+"\n")
print(len(nodes),len(links),sum(len(edge["points"]) for edge in links))
