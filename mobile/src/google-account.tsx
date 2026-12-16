import Constants, { ExecutionEnvironment } from "expo-constants";
import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { Platform } from "react-native";
import type { User } from "@react-native-firebase/auth";

const clientId = Constants.expoConfig?.extra?.googleWebClientId;
// expoGoConfig can also contain the embedded manifest in a standalone APK.
const available = Platform.OS === "android" && !!clientId &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

async function loadGoogle() {
  const [firebase, { GoogleSignin }] = await Promise.all([
    import("@react-native-firebase/auth"),
    import("@react-native-google-signin/google-signin"),
  ]);
  GoogleSignin.configure({ webClientId: clientId });
  return { firebase, google: GoogleSignin, auth: firebase.getAuth() };
}

type Services = Awaited<ReturnType<typeof loadGoogle>>;
type Action = "login" | "logout" | "delete";

function useSession() {
  const [services, setServices] = useState<Services>();
  const [user, setUser] = useState<User | null>(null);
  const [busy, setBusy] = useState<Action | "loading" | null>(available ? "loading" : null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!available) return;
    let mounted = true;
    let unsubscribe: (() => void) | undefined;
    void loadGoogle().then(s => {
      if (!mounted) return;
      setServices(s);
      unsubscribe = s.firebase.onAuthStateChanged(s.auth, current => {
        setUser(current);
        setBusy(previous => previous === "loading" ? null : previous);
      });
    }).catch(() => {
      if (!mounted) return;
      setMessage("Google sign-in is unavailable. You can still use X1 as a guest.");
      setBusy(null);
    });
    return () => { mounted = false; unsubscribe?.(); };
  }, []);

  async function run(action: Action) {
    if (!services || busy) return;
    const { auth, google, firebase } = services;
    setBusy(action);
    setMessage("");
    try {
      if (action === "login") {
        await google.hasPlayServices({ showPlayServicesUpdateDialog: true });
        const result = await google.signIn();
        if (result.type === "cancelled") return;
        if (!result.data.idToken) throw new Error("Missing ID token");
        await firebase.signInWithCredential(auth, firebase.GoogleAuthProvider.credential(result.data.idToken));
      } else if (user) {
        if (action === "delete") await firebase.deleteUser(user);
        else await firebase.signOut(auth);
        await google.signOut().catch(() => undefined);
        setMessage(action === "delete" ? "X1 account deleted. You’re back in guest mode." : "Signed out. You’re back in guest mode.");
      }
    } catch (error) {
      const code = (error as {code?: string})?.code;
      if (code === "auth/requires-recent-login") setMessage("Sign out and sign back in before deleting your X1 account.");
      else if (action === "login") setMessage("Couldn’t sign in. Check your connection and Google Play services, or continue as a guest.");
      else setMessage("Couldn’t complete that request. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  }
  return { user, busy, run, message, available: !!services };
}

const Session = createContext<ReturnType<typeof useSession> | null>(null);
export function GoogleAccountProvider({ children }: PropsWithChildren) {
  const session = useSession();
  return <Session.Provider value={session}>{children}</Session.Provider>;
}
export function useGoogleAccount() {
  const session = useContext(Session);
  if (!session) throw new Error("Missing GoogleAccountProvider");
  return session;
}
