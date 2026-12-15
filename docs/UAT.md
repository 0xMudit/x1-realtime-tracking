# Ride demo acceptance report

**15 December 2026 · [Production demo](https://x1-kashmir.vercel.app/demo) · [Feature inventory](FEATURES.md)**

## What passed on the latest sandbox release?

The deployed [ride demo](https://x1-kashmir.vercel.app/demo) passed the 50 original HTTP checks and 43 additional dispatch and checkout checks on 15 December 2026. The latter used generated test wallets and the built-in X1 payment sandbox. They verified signature replay rejection, separate roles, conflicting driver commitments, account recovery, declines, locked amounts, approval, refund and idempotency. The hosted dispatch source was the local shortlist.

A separate run used Redis 7 through a local REST adapter. All 43 checks passed with Redis required. A radius query excluded a distant vehicle. The test waited for actual dispatch key expiry. Signed Stripe fixtures passed locally, including invalid signature rejection. The hosted Stripe checkout, managed Upstash and physical wallet extensions were not exercised.

A visual check in Brave showed the cab rotating through bends and other nearby vehicles travelling along their respective roads. The [motion test](../scripts/motion-uat.mjs) evaluated 2,000 intervals per round trip using the deployed routing API. Delhi returned 134 vertices over approximately 2.60 km and Jabalpur returned 193 over 5.10 km. These checks verify sample routes and headings, not lane accuracy in every city. See the [sandbox guide](demo/SANDBOX.md) to repeat the tests.

## Did a passenger complete a trip?

Yes. A browser run used Connaught Lane and India Gate in Delhi. The app displayed 30 road vehicles and eight nearby offers across four categories. The quotes were ₹130 for the cab, ₹85 for the auto, ₹50 for the shuttle and ₹60 for the bike.

CAB-01 declined. CAB-02 accepted. Refreshing the tab kept the assigned driver and ₹130 quote. The driver arrived, the passenger entered the pickup PIN, and remaining distance decreased from 3.0 km to 1.2 km before checkout. The receipt and a four-star review survived another refresh. A 390 × 844 browser viewport had no horizontal overflow. This was a browser simulation, with the passenger and driver tabs in one session.

## What else passed?

| Story | Acceptance criteria exercised | Evidence |
| --- | --- | --- |
| [#19](https://github.com/0xMudit/x1-realtime-tracking/issues/19) | Refuse invalid keys and viewer mutations. Redact the PIN, private review and invite tokens. Restore the active guest session. | Production API and browser |
| [#20](https://github.com/0xMudit/x1-realtime-tracking/issues/20) | Reject distant vehicles. Offer the nearest first, reassign on decline, exhaust the list and support automatic assignment. Concurrent accept and decline produce one successful write and one conflict. | Local and production API. The 60-second expiry test ran locally. |
| [#21](https://github.com/0xMudit/x1-realtime-tracking/issues/21) | Reject a wrong PIN, lock after five attempts, allow cancellation and expose the check-in to a viewer. | Local and production API |
| [#22](https://github.com/0xMudit/x1-realtime-tracking/issues/22) | Reject an out-of-range change, keep the trip usable and reroute to a valid point. | API fixtures and browser ETA |
| [#23](https://github.com/0xMudit/x1-realtime-tracking/issues/23) | Verify supply factor and fare. Preserve the quote after reroute. Reject early checkout and replay a completed checkout without another revision. | Local and production API |
| [#24](https://github.com/0xMudit/x1-realtime-tracking/issues/24) | Reject a six-star rating, save a review and restore receipt history after reload. | API and production browser |
| [#25](https://github.com/0xMudit/x1-realtime-tracking/issues/25) | Reject more than two stops, distant stops and departures outside 12 hours. Verify that a scheduled ride with a stop opens an offer when due. | Local and production API |
| [#26](https://github.com/0xMudit/x1-realtime-tracking/issues/26) | Run the reproducible local read benchmark and acceptance suite. | Results below |

Both the dashboard and ride page returned HTTP 200. The production geographic API returned Jabalpur Railway Station and a separate local route with eight road steps. The Next.js release build, TypeScript and lint checks passed.

## How can I repeat the checks?

Run in a clean checkout using Node 24. The local server uses process memory when no Blob credentials are present.

```sh
npm ci
npm run lint
npm run build
npm run start -- -p 3194
```

In a second terminal run the [acceptance script](../scripts/ride-uat.mjs).

```sh
node scripts/ride-uat.mjs
```

For a deployment you control, pass its base URL as the first argument. This creates synthetic trips against that deployment. The script skips the read benchmark and minute-long expiry check for remote targets.

| Environment | Result |
| --- | --- |
| Local production build, in-memory storage | 253 HTTP checks passed, including 200 benchmark reads |
| Vercel with private Blob persistence | 50 HTTP checks passed |

**Measured locally** with eight concurrent readers and 25 requests each against one shared ride, the last run returned 139 reads/s, 54.6 ms median and 74.3 ms p95. The sample includes local HTTP overhead. It excludes public routing, private storage, real user traffic and long-lived connections. It cannot establish million-user capacity.

## What failed during development?

The first production test exposed a conditional write failure on compressed JSON. A private read could return a weak HTTP ETag while the store expected its strong object tag. The server now checks the current object metadata before committing a matching version. The suite includes a large route fixture and two simultaneous conflicting writes to guard against regression.

## Where does coverage end?

The API suite uses synthetic coordinates and fixture geometries. The browser run tested a real road lookup. The three permissions were exercised with separate credentials over HTTP. Two physical devices, every city, all phone models, physical wallet signing, 24-hour deletion, managed Redis and real payments were not tested. The Go release packages compiled under `go test ./...` and reported no test files.
