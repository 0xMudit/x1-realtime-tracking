# Dispatch, identity and payment sandbox

Use [the live demo](https://x1-kashmir.vercel.app/demo) with sample locations. Everything in this flow is synthetic. No real vehicles, money or emergency services are involved.

## How can I see what a vehicle is doing?

Hover over an unassigned vehicle to highlight its planned loop. The route planner sends a start, turnaround and return point to OSRM for each vehicle. It discards the connector between vehicles in the same routing request. It rejects short, incomplete or out-of-radius circuits. This avoids swapping in an unrelated Delhi route during loading and avoids reversing a car against a one-way street.

The renderer indexes the cumulative distance along the road once, then uses binary search to locate the current segment. It computes orientation from the tangent within four metres either side of the vehicle. Fractional map pixels keep low-speed motion smooth between dashboard updates. Route overlays use the original vertices. Markers may be hidden when two vehicles overlap at the current zoom. No lane-level positioning or live traffic feed is available.

## How can two people use separate wallets?

1. In the passenger tab, choose **Sign in with wallet**. Review the domain and sign the login challenge with a test account. No transaction or payment approval is required.
2. Open **Wallet dispatch and recovery**, require a different signed-in driver and book. Save the ride ID.
3. Open the driver invite in a separate browser with another test account. Sign in, accept within 60 seconds, arrive and enter the passenger's PIN. A wallet already driving a verified trip cannot accept another one.
4. To recover in a new browser, sign in again with the original account. Enter the ride ID in the recovery panel. Only the matching passenger or assigned driver gets their original role.

The [wallet sign-in message](https://eips.ethereum.org/EIPS/eip-4361) includes the host, chain, nonce, expiration and issuance time. The server verifies the signature and consumes each challenge once. Challenges last five minutes and sessions last 24 hours. Signing out clears the tab's local session. Access keys and session credentials should stay private. The demo supports ordinary Ethereum accounts. It does not check government identification, driver licences, insurance or eligibility. Driver exclusivity applies to a signed-in account. Separate guest simulations still have independent vehicles.

Private storage holds trip data, driver assignments and authentication records. Trip updates use conditional writes. The driver commitment and trip write are separate operations. A failed commitment can temporarily block another acceptance until recovery. The server limits booking, authentication, write and read traffic in one-minute windows. Redis shares counters when connected. An in-memory fallback applies per process.

## How is Redis enabled?

The Vercel team owner must first [review the Upstash marketplace terms](https://vercel.com/0x-mudit/~/integrations/accept-terms/upstash?source=cli). Install the free Redis integration for the X1 Kashmir project with automatic upgrades off. An existing database can also supply a server-only URL and token pair, either KV_REST_API_URL and KV_REST_API_TOKEN or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. Deploy again after setting variables.

The [REST transaction](https://upstash.com/docs/redis/features/restapi) indexes candidate positions by type and ride snapshot, applies a 60-second expiry, requests ascending distance via [GEOSEARCH](https://redis.io/docs/latest/commands/geosearch/) and checks the TTL. The server independently validates the 2 km boundary and profile type. If Redis is absent, unavailable or returns an incomplete result, the fallback sorts the validated shortlist in memory. The Fleet panel shows the source for a booked trip. This is a short-lived simulation index.

## How do I test payments?

At checkout choose **Test a decline** and verify the trip remains payable. Select **Approve test payment**, inspect the receipt and open **Payment details** to refund. The X1 sandbox uses a server-generated reference and the locked INR fare in paise. Retrying a completed payment or refund returns the existing outcome.

The optional Stripe adapter accepts a test key only. To enable it, put a sandbox STRIPE_SECRET_KEY beginning with sk_test_ in the server environment. Create a test webhook for checkout.session.completed and checkout.session.expired at `https://x1-kashmir.vercel.app/api/payments/webhook`. Save its signing secret as STRIPE_WEBHOOK_SECRET in the same environment and redeploy. Never commit these values or send them in chat.

The handler verifies the signature on the original request body. It re-reads the Checkout Session and verifies the trip, amount, currency, test mode and captured charge. A return URL alone cannot mark the trip paid. Use **Check payment status** to reconcile a pending transaction or refund. External sandbox operations depend on provider credentials and availability. See [Stripe testing](https://docs.stripe.com/testing), [webhook verification](https://docs.stripe.com/webhooks/signature) and [refunds](https://docs.stripe.com/api/refunds/create).

## How can I reproduce the tests?

Use Node 24, a clean checkout and Docker. The Redis test starts Next.js on loopback port 3195. Its loopback HTTP adapter translates the transaction payload into real Redis commands. It also checks signed Stripe fixtures without contacting Stripe.

```sh
npm ci
npm run build
docker run -d --rm --name x1-uat-redis-3194 -p 127.0.0.1:16394:6379 redis:7-alpine
node scripts/redis-uat.mjs
docker stop x1-uat-redis-3194
```

Run the other checks against a deployment you control. They create synthetic test trips, use temporary wallets and request public landmark routes.

```sh
node scripts/ride-uat.mjs https://x1-kashmir.vercel.app
node scripts/dispatch-uat.mjs https://x1-kashmir.vercel.app
node scripts/motion-uat.mjs https://x1-kashmir.vercel.app
```

Set EXPECT_REDIS=1 before the dispatch test to require an actual Redis shortlist. See the [release results](../UAT.md).
