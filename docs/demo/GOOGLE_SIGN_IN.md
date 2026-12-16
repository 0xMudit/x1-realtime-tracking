# Can I ride without signing up?

Yes. X1 Kashmir opens in guest mode. You can search, book a simulated ride, and join a convoy without a Google account.

## How do I sign up or return?

On the [website](https://x1-kashmir.vercel.app/), select **Continue with Google** in the header. In the Play build, open **Account** and use the same button. Choose your Google account. Firebase creates a profile on the first visit and restores it on subsequent visits. Closing the chooser leaves you in guest mode.

## What follows me across devices?

Your Google identity maps to a Firebase user ID in the same project on both clients. Each client keeps its own signed-in session. Sign in separately on each device. X1 requests basic profile and email information. It has no access to your inbox.

Signing in leaves simulated credit, saved places, ride access, local receipts, and Convoy membership separate. A signed-in passenger still needs the original trip or invitation link on a second device. A guest profile name stays on the original device. Firebase user IDs and email addresses are never added to ride or Convoy invitations.

## How do I sign out or delete my account?

Open the profile menu on the web or the Android **Account** tab. **Sign out** returns to guest mode. **Delete X1 account** asks for confirmation, then deletes the Firebase profile. If Firebase asks for a fresh login, sign out and back in first. You can also use the [account page](https://x1-kashmir.vercel.app/account) without the app. Your Google account stays intact. To remove shared positions, stop sharing and leave or end the convoy separately.

## How is it configured?

- Enable the Google provider in Firebase Authentication. Authorize each production hostname explicitly. Both clients use one Firebase project.
- Web uses the Firebase JavaScript SDK and a user-initiated popup. Set `NEXT_PUBLIC_X1_FIREBASE` to a single JSON object containing only the Firebase Web app's public `apiKey`, `projectId`, `appId` and `authDomain` values. Put it in an ignored `.env.local` for local development or the deployment's build environment. Rebuild after changes. Keep server credentials out of client configuration. With the variable absent the web demo remains usable as a guest.
- Android uses the native Google account picker and exchanges the Google ID token with Firebase Authentication. Register the SHA-1 fingerprints of the Play distribution certificates in the matching Firebase Android app. Refresh the ignored `mobile/google-services.json` after enabling Google or changing certificates. The Expo configuration reads the web OAuth client ID from that file. See [the release guide](../../mobile/ANDROID-RELEASE.md). An APK signed locally with a different certificate requires its own registered development fingerprint. Expo Go and Android's embedded workspace use guest mode. Open the native Account tab or a full browser to sign in.

## How do I test it?

Install the root dependencies and Firebase CLI. From the repository root run

```sh
firebase emulators:exec --project demo-x1-account --only auth --config scripts/firebase-test.json "node scripts/firebase-auth-uat.mjs"
```

The test uses two Firebase JS clients and a fictional Google identity with the local Authentication emulator. It covers registration, sign-out, a returning user with the same UID, deletion and a new UID after re-registration.

For a release check, open the website and the Play-signed app. Cancel the chooser and check guest access. With a dedicated test account, sign in, reopen the app, confirm the profile, and sign out. Verify a guest ride remains accessible. Use a disposable account to test deletion.
