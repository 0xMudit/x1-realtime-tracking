import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { MorePage } from "../../../../components/MorePage";
import { colors } from "../../../theme";

const contact = "0xmudit@gmail.com";
const sections = [
  [
    "Optional Google sign-in",
    "Use X1 as a guest or continue with Google. Firebase Authentication stores your account ID, Google profile name, email and profile photo URL until you delete the account. X1 does not request access to Gmail messages. Use Account to sign out or delete your X1 account. Signing in does not share your name with a convoy.",
  ],
  [
    "Ride is a simulation",
    "Bookings, drivers and wallet credit are simulated. No real driver is dispatched and no money changes hands. You can choose a pickup manually. If you use your current location, the app uses your phone’s location to set it.",
  ],
  [
    "Convoy uses real locations",
    "Joining a convoy does not start location sharing. When you turn it on, X1 sends your precise location, time and accuracy to the convoy service. Everyone in the group can see your name, role, vehicle, status, position and recent trail. Anyone with the link can join, so only invite people you trust.",
  ],
  [
    "Background sharing",
    "If you choose Share in background, updates can continue when the screen locks or the app is not in use. Tap Stop in Convoy to stop sharing and clear your location and trail from the server. If you are offline, reconnect to complete removal. You can also revoke location access in Android settings.",
  ],
  [
    "How long data stays",
    "Leaving removes your convoy position. Ending the group deletes the room. Rooms normally expire after 8 hours and become inaccessible at expiry. Expired records are cleaned up separately. Members may keep their own copies of information they saw.",
  ],
  [
    "Maps and trip services",
    "Ride sends pickup and destination details, searches and route coordinates to X1 to find places, calculate routes and simulate trips. Shared ride links give access to trip information. Search and routing use Photon and OSRM. Android map tiles come from OpenFreeMap. These services may receive network details such as IP addresses and the area viewed. X1 uses Vercel and Supabase to process and store trip data.",
  ],
  [
    "Android crash reports",
    "Android releases use Google Firebase Crashlytics to diagnose crashes. Reports can include stack traces, error messages, app state, device and OS details, and installation identifiers. X1 does not add your name, trip details or location to diagnostic logs.",
  ],
  [
    "On your device",
    "X1 saves preferences, demo wallet information and up to 20 ride receipts on this device. Clear receipts in Activity. Convoy access is saved in secure storage to reopen your group. Stop sharing and leave or end the convoy before clearing app storage.",
  ],
  [
    "Questions or deletion requests",
    "Contact Muditya using the address below. Do not include private invitation links, passwords or precise coordinates.",
  ],
];

export default function Privacy() {
  return (
    <MorePage title="Privacy and support" subtitle="X1 Kashmir · Muditya · 16 December 2026">
      {sections.map(([title, body]) => (
        <View key={title} style={styles.block}>
          <Text accessibilityRole="header" style={styles.heading}>
            {title}
          </Text>
          <Text style={styles.body}>{body}</Text>
        </View>
      ))}
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL("mailto:" + contact)}>
        <Text selectable style={styles.email}>
          {contact}
        </Text>
      </Pressable>
    </MorePage>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: 24, gap: 7 },
  heading: { fontSize: 18, fontWeight: "700", color: colors.text },
  body: { color: colors.muted, fontSize: 15, lineHeight: 23 },
  email: { fontSize: 16, color: colors.green, paddingVertical: 16 },
});
