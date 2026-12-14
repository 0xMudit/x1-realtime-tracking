# X1 Kashmir for Android

The Expo app is a native companion to the web tracking lab. It gives a reviewer three views of one local synthetic trip: a guest passenger booking flow, a driver console, and fleet operations.

## Run on an Android phone with Expo Go

1. Install **Expo Go** from Google Play on the Android phone.
2. From the repository root, run:

   ```sh
   cd mobile
   npm install
   npx expo start
   ```

3. Keep the phone and development computer on the same Wi-Fi network, then scan the terminal QR code with the phone camera or Expo Go.
4. If the network blocks local discovery, run `npx expo start --tunnel` instead.

This app uses Expo SDK 58 and `react-native-maps`, which is included in Expo Go for that SDK. On Android, it uses Google Maps native dark styling, so it does not depend on CARTO raster tiles or a CARTO key. Location permission is requested only when the user taps the pickup location control; if declined, Connaught Place in Delhi stays available as the default.

## Demo flow

1. In **Passenger**, choose a pickup and destination using place suggestions, select Cab, Auto, or Bike, then confirm the synthetic fare.
2. The app shows a generated driver profile and moves the selected vehicle toward pickup. Switch to **Driver** to mark arrival immediately, or let the short passenger-side arrival simulation finish.
3. Return to **Passenger** and start the ride. The vehicle moves along the fetched road route when available, otherwise along a clearly synthetic fallback.
4. Complete the simulated checkout. **Fleet** shows online counts, demand heat, and ride activity. The same map includes all 30 synthetic vehicles and a passenger waiting marker.

The app uses public Photon geocoding, OSRM routing, Google Maps basemap tiles, and RandomUser portrait data when network access is available. If Photon is unreachable, it uses a visibly labeled approximate offline pin so the demo can continue. Routes fall back to a synthetic line if OSRM is unavailable. No vehicle is dispatched and no payment is taken. Guest passenger and driver views share state on this device; there is no account service, wallet authentication, backend sync, or push notification service in the native prototype.

## Native app builds

Expo Go is the fastest way to try this project. For a distributable Android app, configure `GOOGLE_MAPS_API_KEY` for the map provider and use an EAS development or production build:

```sh
npx eas-cli@latest build --platform android --profile preview
```

Read the [Expo SDK 58 map view guide](https://docs.expo.dev/versions/v58.0.0/sdk/map-view/) and [Expo Router guide](https://docs.expo.dev/router/introduction/) for platform setup and navigation details.
