# Can two people follow the same ride?

Yes. Open [X1 Kashmir](https://x1-kashmir.vercel.app/) as a guest. Use public landmarks and select **Manual dispatch** to see a real handoff between two browser sessions. All drivers, demand, trips and payments are simulated.

## Do I need an account?

No. Start in guest mode, or select **Continue with Google** on the web or in the Android **Account** tab. The same button creates and restores your profile. [How sign-in and account deletion work](GOOGLE_SIGN_IN.md).

## What should I try?

1. Choose a pickup. The app restores a saved location or requests browser location. Deny access to start from Connaught Place in Delhi. You can type a different pickup in any supported city.
2. Choose **India Gate** for a Delhi trip, or search near your own pickup. Search, stops, booking and destination changes support citywide trips with a 100 km straight-line guard from pickup. You can add up to two stops in order and schedule up to 12 hours ahead.
3. Open **City view** and tap a bright vehicle. Check the driver, pickup time and blue approach route, then choose **Book** for that ID. Muted vehicles are busy. Alternatively choose a cab, auto, bike or shuttle for automatic matching within 2 km. A booking requires road geometry for the trip and the driver approach. If routing fails, try another landmark or retry routes.
4. Book. An exact request has just one candidate. A decline ends that request. To see reassignment, choose automatic matching with several nearby drivers. With manual dispatch, open **Driver** or copy **Driver link** to a separate browser. Decline the first offer and accept the next within 60 seconds. A single driver link controls the simulated driver console across reassignments.
5. Copy **Share read-only trip** to an observer. They can see the route and a passenger check-in. They cannot access the pickup PIN, review or action controls. Check-ins and calls are simulations.
6. Let the vehicle reach pickup. Enter the four-digit passenger PIN to start. Five failed attempts require cancellation and rebooking. The map follows the moving vehicle automatically. Drag to explore or select **Full route** for an overview. Select **Follow ride** to return to the vehicle. While moving, try changing the destination. A successful update replaces pending stops and keeps the original fare.
7. Finish with **Approve test payment**. Rate the trip and add optional feedback. **Ride history** stores up to 20 receipts on this browser. You can clear it locally.

## Where does the distance come from?

The map opens within 2 km of pickup. **City view** fits the road circuits for 35 cabs, 20 autos, 10 buses and 35 bikes. The first circuit targets three cabs, two autos, two bikes and a shuttle near pickup. The [fleet generator](../../components/demo-fleet.ts) spaces the remaining drivers along seven directed circuits, including the road back to each start. Many drivers share a route. Leaflet hides markers that would overlap at the current zoom. Zoom in to reveal them.

Photon supplies an approximate city bounding box where available. The generator expands the half-axes by 16% and limits each to 8–48 km. Without a usable box it targets 28 km around pickup. These are placement estimates. Roads can cross municipal boundaries. Search also uses Delhi landmarks and [DataMeet railway stations](https://github.com/datameet/railways). OSRM supplies road geometry from OpenStreetMap. If one circuit fails the app reuses another valid loop at different starting positions. Sparse coverage or an outage can reduce the fleet.

Selecting a synthetic driver freezes the preview. Booking claims inventory shared within the same H3 pickup cell. A manual offer holds its shortlist until dispatch resolves. Selecting a driver in another browser can fail if a competing reservation wins first. See [the engineering notes](ENGINEERING.md). An exact request uses one candidate for the fare calculation. Automatic matching can yield a lower fare when multiple drivers are nearby.

The app interpolates by distance along the route. Dispatch ranks drivers by the routing provider's original ETA. A user-booked cab, auto, bike or bus takes 30 seconds from assignment to pickup and another 30 seconds from Start ride to checkout, regardless of distance. Waiting for the PIN is separate. A reroute preserves the original deadline. The Dispatch Inspector shows the routing provider’s original estimates. Background traffic and receipt replay default to 1×. The driver can still explicitly simulate arrival. Demand shading reflects waiting passengers in [Living City](LIVING_CITY.md).

## How does the quote work?

| Class | Base INR | INR per road km |
| --- | ---: | ---: |
| Cab | 67 | 18 |
| Auto | 38 | 13 |
| Shuttle | 23 | 7 |
| Bike | 26 | 9 |

For each available vehicle below four of the chosen type, add 5% to the base plus distance price. Three available cabs start at 1.05×. Add 0.05 per waiting group within 2 km, capped at ten groups, and 0.10 in rain. Pooled cabs receive a 20% discount before rounding to the nearest ₹5. This is an X1 supply model. The server checks the inputs and calculates the fare from client-supplied distance and synthetic candidates. A production fare service would independently obtain routes, inventory and pricing.

Open **Ride options** for expanded discovery within 12 km or a shared cab. X1 compares five synthetic co-riders at 19 possible stops on your road. Each walk must be within 200 m. The score rewards shared distance and subtracts four metres per metre walked. Stops must cover at least 20% of the ride in the direction of travel. After a detour, remaining stops move along the new geometry while boarding times stay fixed. **Why this driver?** draws alternatives in blue and the winner in green. Stars are illustrative. The visitor timer compares completion to the fixed demo schedule. For an independent ETA check, open **Living City → Outlook**. Each simulated driver forecasts pickup time using road distance and speed at assignment. The actual time includes signals and changing traffic. Mean absolute error covers completed approaches and excludes cancelled offers.

During a single-destination ride use **Road closure or destination change**. Two waypoints on opposite sides of the blocked stretch generate candidate detours. X1 checks each segment against a 45 m exclusion zone and chooses the fastest valid alternative. If neither clears it, the trip continues on the original route. The locked fare stays unchanged.

**Simulate lost confirmation** holds the sandbox receipt privately until reconciliation. **Recover payment receipt** returns that original approval. A repeated recovery returns the same reference.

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

The API checks the candidate, revision, role and permitted state transition. A conditional write prevents two competing changes from silently replacing one another. Timers are calculated on the next request, including schedule activation, offer expiry, arrival and completion. There is no background job or guaranteed notification. Active tabs poll while visible. The assigned vehicle is shared. A shared checkpoint restores the background fleet every ten seconds during normal playback. Use the panel edge button to hide the ride controls and reopen them without losing the draft.

## What is stored?

- Pickup is cached in a 30-day cookie. Geographic searches and road lookups send coordinates to the configured map services. Portraits come from Random User.
- The hosted demo uses private Blob storage with a one-day deletion timer from the last write. Local runs without a Blob token use process memory. The web API is separate from the Go tracking prototype and Expo app.
- Optional Upstash REST credentials enable an expiring per-request Redis GEO index. Without them, the service sorts the validated candidate list in memory. This demo does not allocate a global driver pool.
- Trips use private links for the guest, driver and viewer. See the [sandbox guide](SANDBOX.md) for manual dispatch and test refunds. No funds move and no driver is contacted.

See the [acceptance checks](../UAT.md) and [feature inventory](../FEATURES.md).
