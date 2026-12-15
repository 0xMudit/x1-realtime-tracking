import type {Place} from "@/shared/geo-client";

export function savePickup(place: Place) {
  try {
    document.cookie = `x1_pickup=${encodeURIComponent(JSON.stringify(place))}; Path=/; Max-Age=2592000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  } catch { /* The demo works when cookies are disabled. */ }
}
export function savedPickup(): Place | null {
  try {
    const value = document.cookie.split("; ").find((part) => part.startsWith("x1_pickup="))?.slice(10);
    if (!value) return null;
    const place = JSON.parse(decodeURIComponent(value)) as Place;
    return typeof place.name === "string" && Array.isArray(place.point) && place.point.length === 2 &&
      Number.isFinite(place.point[0]) && Math.abs(place.point[0]) <= 90 && Number.isFinite(place.point[1]) && Math.abs(place.point[1]) <= 180 ? place : null;
  } catch { return null; }
}
