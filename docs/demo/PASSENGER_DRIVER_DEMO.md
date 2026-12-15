# Can two people follow the same ride?

Yes. Open [X1 Kashmir](https://x1-kashmir.vercel.app/) as a guest. Use public landmarks and select **Manual dispatch** to see a real handoff between two browser sessions. All drivers, demand, trips and payments are simulated.

## What should I try?

1. Choose a pickup. The app restores a saved location or requests browser location. Deny access to start from Connaught Place in Delhi. You can type a different pickup in any supported city.
2. Choose **India Gate** for a Delhi trip, or search near your own pickup. Each destination and optional stop must be within 20 km straight-line distance. You can add up to two stops in order and schedule up to 12 hours ahead.
3. Choose a cab, auto, bike or shuttle with supply within 2 km. A booking requires road geometry for the trip and the driver approach. If routing fails, try another landmark or retry routes.
4. Book. For a solo run the closest eligible candidate is assigned automatically. With manual dispatch, open **Driver** or copy **Driver link** to a separate browser. Decline the first offer and accept the next within 60 seconds. A single driver link controls the simulated driver console across reassignments.
5. Copy **Share read-only trip** to an observer. They can see the route and a passenger check-in. They cannot access the pickup PIN, review or action controls. Check-ins and calls are simulations.
6. Let the vehicle reach pickup. Enter the four-digit passenger PIN to start. Five failed attempts require cancellation and rebooking. The map follows the moving vehicle automatically. Drag to explore or select **Full route** for an overview. Select **Follow ride** to return to the vehicle. While moving, try changing the destination. A successful update replaces pending stops and keeps the original fare.
7. Finish with **Approve test payment**. Rate the trip and add optional feedback. **Ride history** stores up to 20 receipts on this browser. You can clear it locally.

## Where does the distance come from?

The map opens on a small white passenger with a 2 km pickup radius. Pan or zoom out to explore the wider fleet. Destinations can still be up to 20 km away. The map uses Leaflet with OpenStreetMap data. Photon provides place search alongside Delhi landmarks and [DataMeet railway stations](https://github.com/datameet/railways). OSRM provides road legs. The fleet generator attempts 30 positions around pickup, including three cabs, two autos, two bikes and one shuttle within 2 km. Routes outside their assigned radius are discarded. Markers too close on screen are hidden. A visitor may see fewer vehicles depending on coverage and zoom.

The app interpolates by distance along the route. The road ETA uses the provider's nominal duration, scaled by remaining distance. The demo clock compresses an approach into 12–24 seconds and a ride into 24–90 seconds. Demand circles are illustrative.

## How does the quote work?

| Class | Base INR | INR per road km |
| --- | ---: | ---: |
| Cab | 67 | 18 |
| Auto | 38 | 13 |
| Shuttle | 23 | 7 |
| Bike | 26 | 9 |

For each available vehicle below four of the chosen type, add 5% to the base plus distance price. Three available cabs give a factor of 1.05. Round to the nearest ₹5. This is an X1 supply model. The server checks the inputs and calculates the fare from client-supplied distance and synthetic candidates. A production fare service would independently obtain routes, inventory and pricing.

## How does state survive a page refresh?

```mermaid
flowchart LR
  P[Passenger] -->|Create or update| A[Next.js journeys API]
  D[Driver link] -->|Accept or decline| A
  V[Observer link] -->|Read only| A
  A -->|Conditional write| B[Private Vercel Blob]
  A -->|Role-specific snapshot| P
  A -->|Trip state| D
  A -->|Trip state| V
  P --> G[Geo API]
  G --> O[Photon and OSRM]
```

The browser saves a trip ID and role token in session storage. Shared links use a URL fragment that is removed after opening. Treat these links like passwords. Access expires after 24 hours. A driver link grants control over the simulated offers for this trip only.

The API checks the candidate, revision, role and permitted state transition. A conditional write prevents two competing changes from silently replacing one another. Timers are calculated on the next request, including schedule activation, offer expiry, arrival and completion. There is no background job or guaranteed notification. Active tabs poll while visible. The assigned vehicle is shared. Other moving vehicles are generated locally for each browser.

## What is stored?

- Pickup is cached in a 30-day cookie. Geographic searches and road lookups send coordinates to the configured map services. Portraits come from Random User.
- The hosted demo uses private Blob storage with a one-day deletion timer from the last write. Local runs without a Blob token use process memory. The web API is separate from the Go tracking prototype and Expo app.
- Optional Upstash REST credentials enable an expiring per-request Redis GEO index. Without them, the service sorts the validated candidate list in memory. This demo does not allocate a global driver pool.
- Optional signed wallet challenges bind driver and passenger actions to separate accounts. Guest mode remains available. See the [sandbox guide](SANDBOX.md) for dispatch, account recovery and test refunds. No funds move and no driver is contacted.

See the [acceptance checks](../UAT.md) and [feature inventory](../FEATURES.md).
