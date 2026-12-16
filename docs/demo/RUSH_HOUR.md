# Can 64 cabs handle 300 requests during rush hour?

[Start the Delhi sample](https://x1-kashmir.vercel.app/#rush/delhi) to run the experiment at 30× speed. Choose 1× through 120× in the player. Pause and replay keep your chosen speed. Rejoin returns to the shared 30× clock. The separate [guided tour](https://x1-kashmir.vercel.app/engineering/tour) starts at 2× and offers 0.5× through 8×. Both players are available in the Android app under More.

## How can I use my own city?

[Launch local Rush Hour](https://x1-kashmir.vercel.app/#rush) to use the pickup saved in Ride demo. With no saved pickup the app requests location permission. **Use my location** refreshes the center from the device. If access is denied the sample opens with a notice. If road coverage fails, retry or choose **Delhi sample**.

The [local network builder](../../lib/local-network.ts) rounds coordinates to two decimal places. A single directed tour requests 62 road links connecting 20 hubs. It checks every point against a 19 km radius, leaving a kilometre for rounding. It retries a smaller grid if a road extends too far or two hubs snap to the same place. The local simulation uses the same dispatch engine and 64 cabs as the Delhi experiment. The passenger demo has a separate 100-vehicle fleet.

## What should I try first?

1. Watch **Waiting** as demand moves across Delhi. Select a demand zone to zoom into its H3 cell. The multiplier reflects local pressure on the idle fleet.
2. Pick a moving cab or open **Trips**. Inspect its pickup, quoted fare, estimated time to the final stop and any extra travel from sharing. Some matches show how much faster another driver was than the closest one by straight-line distance.
3. Select **GPS correction** to compare a noisy location sample with its projection onto the assigned road. Use **Replay trip** to watch the dispatch from the beginning.
4. Return to **Operations** and switch **Pooling** or **Reposition** off. Each change restarts the same requests. Drag the timeline to the end to compare peak queues and completion times.
5. Open **Share live** on a second device. Both viewers follow the same start time. Pause and scrub independently, then press **Rejoin** to catch up.

## What changed when the policies changed?

The [acceptance script](../../scripts/rush-uat.mjs) queried the deployed simulation for seed 21. Each run completed all 300 requests. Peak queue counts requests awaiting assignment, excluding riders already matched to an approaching cab.

| Pooling | Reposition | Riders sharing | Empty relocations | Peak queue | Simulated duration |
| --- | --- | ---: | ---: | ---: | ---: |
| On | On | 168 | 16 | 82 | 92 min |
| On | Off | 154 | 0 | 94 | 97 min 15 s |
| Off | On | 0 | 10 | 133 | 114 min 45 s |
| Off | Off | 0 | 0 | 129 | 114 min 30 s |

**Repositioning has a cost.** With pooling off, repositioning raised the peak queue by four. An empty cab committed to a relocation is unavailable for a new pickup until it arrives. With pooling on, repositioning lowered the peak by 12. These are results for one synthetic demand pattern. Generalizing would require more seeds, real demand and a measure of empty distance.

## How does dispatch work?

- **Geography.** The [road graph](../../shared/rush-network.json) stores 20 Delhi hubs and 62 directed links with OSRM routes based on [OpenStreetMap contributors’ data](https://www.openstreetmap.org/copyright). The [builder](../../scripts/build_rush_network.py) runs separately. Playback needs no directions requests.
- **Matching.** The [engine](../../lib/rush-engine.ts) generates three demand waves over 45 simulated minutes. Every 15 seconds it recomputes travel times between hubs using Floyd–Warshall and serves queued requests in order. It picks the idle cab with the lowest modeled pickup time. The small graph keeps the cubic computation bounded.
- **Traffic.** Congestion changes by place and time. A cab takes the speed of a link when it enters it. The displayed ETA estimates the remaining links using current congestion. The congestion curve is synthetic.
- **Surge.** For each H3 resolution 8 cell, take the larger of queued demand and arrivals over two minutes. Subtract idle supply and floor the excess at zero. Divide by idle supply plus three, round to tenths, add one and cap at 2.5×. Riders do not change their request behavior in response to price.
- **Pooling.** Two willing riders must share a pickup hub. The engine evaluates both drop orders and rejects a pairing if either modeled ride exceeds its direct time by more than 25%. Each shared fare gets a 25% discount.
- **Repositioning.** Every 90 seconds during the demand waves the engine can send up to three idle cabs toward recent unmet demand.
- **GPS.** The [motion code](../../shared/rush-motion.ts) projects synthetic noisy points onto the closest segment of the known road link. It assumes the link is known and can choose the wrong segment near a bend. The map hides idle and overlapping markers for readability.

## How do viewers stay in sync?

The [Next.js handler](../../app/api/rush/route.ts) returns a deterministic dispatch plan and server time. Each instance caches up to eight plans. The [player](../../components/rush-hour.tsx) estimates the clock offset, animates from the plan and resynchronizes after reconnect or tab visibility changes. A shared URL includes the seed, two policy settings, start time and, for local runs, the rounded area coordinates. Share a sample run if you prefer to keep your area private. Opening a finished run shows its end state.

An already loaded page can play the last matching plan offline if browser storage is available. New map tiles and first-time page loads still require connectivity. This experiment uses a shared clock and local playback. The separate Go service demonstrates event streaming.

## How can I reproduce it?

After installing dependencies with `npm ci`, run the checks against the hosted app or substitute `http://localhost:3000` while running `npm run dev`.

```sh
node scripts/rush-uat.mjs https://x1-kashmir.vercel.app
node scripts/city-uat.mjs https://x1-kashmir.vercel.app
```

The checks cover identical demand across policies, valid cells, route continuity, exclusive cab assignments, rider counts, fare bounds, detours, completion and invalid seeds. The API accepts seeds 1–32, for example [seed 21 with both policies](https://x1-kashmir.vercel.app/api/rush?seed=21&pool=1&balance=1). Simulated time measures the modeled fleet. It says nothing about the server's concurrent user capacity.

## What also works in the regular ride demo?

[Book a guest ride](https://x1-kashmir.vercel.app/) to try pickup-time ranking within 2 km, cross-device ride links and state refresh on reconnect. The receipt offers a real-time replay of the final route. Changing destination replaces the route used for replay. No GPS history is recorded for that animation. [Living City](LIVING_CITY.md) also models pooling and congestion in the background of guest bookings.
