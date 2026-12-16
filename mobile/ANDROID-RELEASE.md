# X1 Kashmir on Android

The Play internal track uses `com.mudit.x1kashmir`. The Expo remote version code identifies the binary. Several earlier builds used the same visible version number.

## Why did build 3 close immediately?

An Android 14 x86_64 emulator reproduced the failure using APK splits from the Play bundle. Android reported a successful activity launch but the process exited. The exception came from AndroidX Startup initializing WorkManager. Room could not create `androidx.work.impl.WorkDatabase`. This happens before the map or JavaScript can display anything.

The standalone app renders MapLibre. Linking the unused Android Google Maps package also pulled in WorkManager 2.9.1. The Android build now excludes that package from autolinking. Expo Go still has its built-in map implementation. Release minification and resource shrinking are disabled while verifying startup. This trades package size for easier diagnosis. Retest an optimized release separately before enabling either setting.

## How do I build it?

1. From `mobile`, install locked dependencies with `npm ci`.
2. Use an authorized Firebase account to run `firebase apps:sdkconfig ANDROID 1:253756739354:android:2421faa3a94b3a008066a3 --project x1-kashmir --out google-services.json`. The downloaded client configuration is ignored by Git and included in the EAS upload. A build environment can supply the file path via `GOOGLE_SERVICES_JSON`. Never substitute a service account key.
3. Run `npx tsc --noEmit` and `npm run lint`. Build with `npx eas-cli@latest build --platform android --profile play-internal`.
4. Verify the Gradle symbol upload task succeeded. Crashlytics collects release failures, including Java, JavaScript and native crashes. Precompiled libraries may ship stripped symbols. Retain the matching Hermes source map privately for JS analysis. Never log coordinates, invite links, tokens or passenger details. Check Firebase's [Android disclosure guide](https://firebase.google.com/docs/android/play-data-disclosure) before updating Play Data safety.

## What counts as a launch test?

Install device-specific APKs from the signed AAB with [bundletool](https://developer.android.com/tools/bundletool) on a dedicated emulator. APKs generated locally use a separate test key. Do not install those over a Play-signed copy on a personal phone.

Run `./scripts/check-android-startup.ps1 -Serial emulator-5572 -VersionCode 6` with the actual emulator serial and build number. Complete any initial permission prompt first. Also inspect the rendered map, open Convoy without sharing, deny location, and test a network interruption. An active process alone cannot prove the UI is usable.

Retest the Play-signed upgrade on a physical ARM64 phone. Cover the minimum API 24, Android 14 and a current API level, including a 16 KB page-size device. Record results by build. No single emulator run establishes universal compatibility.

## Which devices have been checked?

| Bundle | Device | Result |
| --- | --- | --- |
| 1.0.1 (5) | Android 14 x86_64 emulator | Upgraded from 3, rendered Ride and Convoy, passed three cold starts. Crashlytics initialized. |
| 1.0.1 (5) | Android 7.0 x86_64 emulator, ES 2.0 | Passed the old WorkManager failure, then hit a native SIGSEGV on the texture rendering thread twice. |
| 1.0.1 (5) | Android 16 x86_64 emulator, 16 KB pages | Ride and Convoy rendered. Slow system startup and a System UI timeout were observed. |
| 1.0.2 (6) | Android 7.0 x86_64 emulator, ES 2.0 | Upgraded from 5 and passed two cold starts. Raster tiles, markers, zoom, pan and the Convoy home screen worked. |
| 1.0.2 (6) | Android 14 x86_64 emulator | Upgraded from 5 and passed three cold starts. Verified the dark native map, Convoy home screen and Crashlytics initialization. The emulator's System UI timed out once and recovered. |

Build 6 checks Android's advertised OpenGL ES version before loading MapLibre. Android 7.x, ES versions below 3.0 and unknown capabilities use a raster map. Verify this path by looking for the zoom buttons and OpenStreetMap attribution. Verify the OpenFreeMap attribution on newer hardware. Test both the Ride and Convoy surfaces. A native renderer crash cannot be caught by a React error boundary.

Build 6 requests 16 KB alignment in the bundle config. All 66 arm64-v8a and x86_64 shared libraries have load segments aligned to at least 16 KB. This is a static packaging check. Android 16 runtime testing above used build 5. Remaining checks include a Play-signed upgrade on the Moto G73 and receipt of a crash report in Firebase.
