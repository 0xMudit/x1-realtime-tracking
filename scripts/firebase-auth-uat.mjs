import assert from "node:assert/strict";
import { initializeApp, deleteApp } from "firebase/app";
import {
  connectAuthEmulator, deleteUser, getAdditionalUserInfo, getAuth,
  GoogleAuthProvider, signInWithCredential, signOut,
} from "firebase/auth";

// Exercise the Firebase-documented mock Google flow exclusively against the local emulator.
const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
assert.match(host ?? "", /^127\.0\.0\.1:\d+$/, "Run with firebase emulators:exec --only auth");
const projectId = "demo-x1-account";
const apps = ["web", "android"].map(name => initializeApp({ projectId, apiKey: "demo-only" }, name));
const [first, second] = apps.map(app => {
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://" + host, { disableWarnings: true });
  return auth;
});
const credential = GoogleAuthProvider.credential(JSON.stringify({
  sub: "example-passenger", email: "passenger@example.com", email_verified: true, name: "Test passenger",
}));
try {
  await first.authStateReady();
  assert.equal(first.currentUser, null);
  const created = await signInWithCredential(first, credential);
  assert.equal(getAdditionalUserInfo(created).isNewUser, true);
  assert.equal(created.user.providerData[0].providerId, "google.com");
  await signOut(first);
  assert.equal(first.currentUser, null);
  const returning = await signInWithCredential(second, credential);
  assert.equal(getAdditionalUserInfo(returning).isNewUser, false);
  assert.equal(returning.user.uid, created.user.uid);
  assert.equal(returning.user.email, "passenger@example.com");
  await deleteUser(returning.user);
  assert.equal(second.currentUser, null);
  const recreated = await signInWithCredential(first, credential);
  assert.equal(getAdditionalUserInfo(recreated).isNewUser, true);
  assert.notEqual(recreated.user.uid, created.user.uid);
  await deleteUser(recreated.user);
  console.log("PASS guest, Google registration, sign-out, same UID on a second client, deletion and re-registration");
} finally {
  await Promise.all(apps.map(deleteApp));
}
