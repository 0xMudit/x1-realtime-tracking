# X1 Kashmir for Android and Expo Go

Open **Ride**, tap **Where to?**, then select a destination and a ride type. The passenger, driver and tracking views use synthetic vehicles and simulated payments.

See the [Google Play artwork package](store/play/README.md) for the app icon, feature graphic, ordered promotional panels, and the original supplied assets with SHA-256 index.

## Run on Android

The Play internal-test build is a standalone Android app. For local UI iteration, Expo Go supports the shared screens and falls back to React Native Maps. Run the following from the repository root.

```sh
cd mobile
npm ci
npx expo start --lan
```

Scan the terminal QR code on a phone using the same Wi-Fi network. Metro watches the shared workspace code and vehicle profiles. Keep the repository directories together.

## What can I try?

- **Ride** opens the dark map with the pickup, four ride types and destination search. Tap the pickup to change it or the location control to request foreground location. Connaught Place is the initial pickup. Choose a search result or a Delhi shortcut. A driving route is required before confirmation.
- **Activity** shows the current ride and up to 20 local demo receipts. Clear receipts here or disable future saving in Settings.
- **Account** lets you edit the guest name and preferred ride on this phone. In the Play build, **Continue with Google** creates or restores your optional X1 profile. Sign out to return to guest mode. Expo Go supports guest mode only. See [Google sign-in](../docs/demo/GOOGLE_SIGN_IN.md).
- **More** opens Settings, Driver, Fleet, and the web workspace. Live tracking, Rush Hour, Engineering, the tour, Capacity lab, Architecture and Industry notes use the interactive web pages in an embedded browser.
- **Map settings** controls heat, trails, route, endpoint pins and the fleet clock. Speed changes apply to background vehicles. The active booking follows the server clock.

## How do I share a booking?

Share a driver invite from the ride details. On a second phone, open **More → Driver console** and paste the full link. The driver can mark arrival and enter the passenger’s pickup PIN. The passenger can also start an ordinary guest ride from the same phone. Use the viewer link for read-only tracking. Invite links grant access to that trip.

## Which backend does it use?

Mobile and web bookings use the same Next.js `/api/journeys` endpoint. The server owns the trip revision, assignment, fare, access checks, PIN verification and sandbox checkout. Expo uses `/api/geo/search` and `/api/geo/route` on the same origin. For local development point `EXPO_PUBLIC_X1_WEB_URL` in `.env.local` at a reachable Next.js server. It defaults to `https://x1-kashmir.vercel.app`. Restart Metro after changes.

The native background fleet has 30 simulated vehicles. It shares vehicle profiles and road interpolation with the web app. It runs locally, separately from the larger city simulation in the web workspace. Vehicles wait at their planned position when routing is unavailable. Active trip credentials stay in memory while the app is running. A full reload discards them.

## UI and maps

### How do I pay for a ride?

Open **Account** to see the X1 Wallet balance. Each guest installation starts with ₹1,00,000 in simulated credit. The server keeps the balance for 30 days after the latest wallet transaction. Separate browsers and app installations have separate demo wallets.

At the destination, review the fare and projected balance, then tap **Pay with wallet**. Rate the driver and submit, or skip the rating. Either action returns to **Find a ride** with the previous drop-off as pickup. The route clears as soon as checkout starts. **Activity** shows saved receipts. Clearing receipts leaves the wallet balance unchanged.

The native screens use [BNA UI](https://ui.ahmedbna.com/docs/components) with a dark palette and SDK 58 adaptations. The original [MIT license](components/ui/LICENSE) is included. The standalone Android build renders maps with [MapLibre Native](https://maplibre.org/maplibre-native/) and the public [OpenFreeMap](https://openfreemap.org/) dark style. It does not require a Google Maps API key or a billing account. Map data attribution remains visible in the map controls. Expo Go uses its compatible map implementation because Expo Go cannot load the custom MapLibre native module.

OpenFreeMap is a public tile service. The demo does not include a service-level availability guarantee. A production deployment should select a tile provider and usage policy appropriate to its traffic.

The map uses native image markers at three display densities. The waving passenger marks pickup. The highlighted vehicle follows the active road segment and the warm passenger clusters mark simulated demand. Toggle these layers under **More → Settings** or use the layers button on the map. Nearby traffic follows the fleet speed control while the booked vehicle uses the shared trip clock.

The marker PNGs are included in the mobile project. After changing artwork in `public/vehicles`, run `node mobile/scripts/map-icons.cjs` from the repository root with the web dependencies installed to refresh them.

Run `npx tsc --noEmit` and `npm run lint` from this directory for development checks.
