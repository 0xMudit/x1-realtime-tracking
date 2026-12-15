import stations from "./indian-rail-stations.json";

const ignored = new Set(["railway", "rail", "station", "junction", "jn", "stn", "rly", "the", "india"]);
function words(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(Boolean);
}
function title(value: string) {
  return value.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

// DataMeet CC0 station coordinates, searched locally near the pickup.
export function searchRailStations(query: string, lat: number, lon: number, radiusKm = 20) {
  const terms = words(query).filter((word) => !ignored.has(word));
  if (!terms.length) return [];
  const wantsRail = words(query).some((word) => ignored.has(word));
  const rad = Math.PI / 180;
  return stations.flatMap((station) => {
    if (!Number.isFinite(station.lat) || !Number.isFinite(station.lon)) return [];
    const name = String(station.name || ""), address = String(station.address || "");
    const nameWords = words(name), haystack = words(name + " " + address + " " + station.code);
    if (!terms.every((term) => haystack.some((word) => word.startsWith(term)))) return [];
    if (!wantsRail && !terms.every((term) => nameWords.some((word) => word.startsWith(term)))) return [];
    const h = Math.sin((station.lat - lat) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(station.lat * rad) * Math.sin((station.lon - lon) * rad / 2) ** 2;
    const km = 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
    if (km > radiusKm) return [];
    const exact = nameWords.filter((word) => !ignored.has(word)).join(" ") === terms.join(" ");
    const city = address.split(",")[0]?.trim() || "";
    return [{ km, exact, feature: { type: "Feature", geometry: { type: "Point", coordinates: [station.lon, station.lat] }, properties: { name: title(name) + " Railway Station", city: title(city), state: station.state || "" } } }];
  }).sort((a, b) => Number(b.exact) - Number(a.exact) || a.km - b.km).slice(0, 5).map((item) => item.feature);
}
