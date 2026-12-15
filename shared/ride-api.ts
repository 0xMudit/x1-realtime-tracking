export type RideStage = "assigned" | "arrived" | "ride" | "checkout" | "complete" | "cancelled";
export type Coordinate = { latitude: number; longitude: number };
export type RideTrip = {
  id: string;
  stage: RideStage;
  vehicle: "cab" | "auto" | "bus" | "bike";
  vehicleId: string;
  pickup: string;
  pickupPoint: Coordinate;
  destination: string;
  destinationPoint: Coordinate;
  driverName: string;
  driverOrigin: Coordinate;
  driverPhoto: string;
  plate: string;
  fare: number;
  createdAt: string;
  updatedAt: string;
  stageStartedAt: string;
  driverProgress: number;
  rideProgress: number;
};
export type CreateRideInput = Pick<RideTrip, "vehicle" | "pickup" | "pickupPoint" | "destination" | "destinationPoint"> & { vehicleId?: string; driverOrigin?: Coordinate };

export function rideApi(baseUrl: string) {
  const base = baseUrl.replace(/\/+$/, "");
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(`${base}${path}`, {
        ...init,
        headers: { "Content-Type": "application/json", ...init?.headers },
        signal: init?.signal ?? controller.signal,
      });
      const body: unknown = await response.json().catch(() => null);
      const message = typeof body === "object" && body !== null && "error" in body ? String((body as { error: unknown }).error) : undefined;
      if (!response.ok) throw new Error(message || `X1 API request failed (${response.status})`);
      return body as T;
    } finally { clearTimeout(timer); }
  }
  return {
    url: (path: string) => `${base}${path}`,
    quotes: (pickupPoint: Coordinate, destinationPoint: Coordinate) => request<Record<"cab" | "auto" | "bus" | "bike", number>>("/v1/demo/quotes", { method: "POST", body: JSON.stringify({ pickupPoint, destinationPoint }) }),
    create: (input: CreateRideInput) => request<RideTrip>("/v1/demo/trips", { method: "POST", body: JSON.stringify(input) }),
    get: (tripId: string, signal?: AbortSignal) => request<RideTrip>(`/v1/demo/trips/${encodeURIComponent(tripId)}`, { signal }),
    action: (tripId: string, action: "arrive" | "start" | "reach" | "checkout" | "cancel") => request<RideTrip>(`/v1/demo/trips/${encodeURIComponent(tripId)}/actions/${action}`, { method: "POST" }),
  };
}
