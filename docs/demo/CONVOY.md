# X1 Convoy

[Open Convoy](https://x1-kashmir.vercel.app/convoy) in two independent browsers to try a shared trip. This is a pilot for small groups. It accepts real positions only after a member opts in. The synthetic taxi simulator runs separately.

## How do I start?

1. On the web, tap **Create convoy**. No typing is required. Your room starts as **Road trip** with an eight-hour expiry. Open **Trip options** before creating it to customize the trip, your name, vehicle or expiry. The lead can invite up to 19 other people.
2. Share the link privately. Open it and tap **Join convoy** to watch under an automatic guest name. Choose a vehicle in **Join options** to participate as a traveller. Web also displays a QR code. On a phone, paste the complete invitation into the Convoy tab or open it in a browser. **Viewer** requires no GPS.
3. As a traveller, choose **Share my location**. In the native app choose foreground or background separately. Web requires an open, active page. Keep the lead tab open so you retain its session. A refresh in that tab restores it.
4. The lead can designate a sweeper, announce a meeting point, pin the lead's own position as a stop and request a regroup. Distances to the lead are straight-line distances. Dotted trails connect sparse GPS samples. They are not navigation routes.
5. Stop sharing to remove your pin and recent trail from the room. Leave or end the room before closing the app. Ending deletes the active room. Closing a tab alone can leave the last fix visible until expiry.

## Who can see a position?

Anyone with the active invitation can join under an unverified display name. Members can see every shared position. Use trusted groups. Replacing an invitation blocks future joins through the old link. Removing a member also rotates the link. Previously viewed positions or screenshots cannot be recalled. Session credentials are separate from the invitation. The web client stores them in session storage and native uses Expo SecureStore.

GPS is processed by the server and stored in PostgreSQL. This is not end-to-end encrypted. A trail contains up to 30 recent GPS samples per traveller. Background location depends on OS permissions, network, battery settings and app lifecycle. A closed or force-quit app can stop sending. A stale marker or a stopped vehicle does not establish an emergency. The map provider receives tile requests for the displayed area.

## What runs where?

Both clients use the same Next.js endpoint, `POST /api/convoy`. Active clients poll every five seconds. Position uploads adapt to motion. A sharing lease prevents late GPS updates after a successful pause. PostgreSQL row locks serialize changes within each convoy. Only hashed member credentials are saved in room state. Invites are bearer capabilities carried in URL fragments and submitted in request bodies. Real positions stay outside the synthetic Kafka stream.

The pilot uses the existing X1 Neon database and Vercel. Apply [the SQL migration](../../supabase/migrations/202612150001_convoy.sql) as the database owner on Neon or Supabase. Use a server-only TLS connection in `CONVOY_DATABASE_URL`, or the X1 `DATABASE_URL` fallback. The application role must own the isolated tables. Supply `CRON_SECRET` on Vercel. Access ends at expiry. Expired rows are purged daily and when a new room is created. Database backups follow provider retention. No extra Supabase project is required.

## How can I verify it?

Install dependencies in the root and in mobile. The native project uses Expo SDK 58. Run `npm ci --legacy-peer-deps` in mobile and `npx expo start`. Set `EXPO_PUBLIC_X1_WEB_URL` for a different HTTPS host. For background GPS, use a native build with background permissions. A standalone Android build also needs the Google Maps SDK key configured in `GOOGLE_MAPS_API_KEY`.

Run these checks against a development server connected to a test database. Each test creates an expiring room using synthetic data and attempts to end it on completion.

```sh
node scripts/convoy-uat.mjs http://localhost:3000
python scripts/convoy-web-uat.py http://localhost:3000
```

Before wider use, test screen lock, denied permissions, process termination and reconnect on physical iOS and Android devices. The pilot does not provide offline history recovery, route-based ETAs, push alerts or replay after a room ends.
