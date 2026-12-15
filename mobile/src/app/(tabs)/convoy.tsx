import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Alert, AppState, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Location from "expo-location";
import { useLocalSearchParams } from "expo-router";
import { RoomClient } from "../../../../shared/convoy-client";
import { nextInterval, type Session } from "../../../../shared/convoy";
import {
  origin,
  asFix,
  getSession,
  saveSession,
  startBackground,
  stopBackground,
  inBackground,
} from "../../convoy-location";
import { Button, ui } from "../../../components/ConvoyControls";
import { ConvoyRoom, type Mode } from "../../../components/ConvoyRoom";
import { ConvoyStart } from "../../../components/ConvoyStart";

function remember(s?: Session) {
  void saveSession(s).catch(() => Alert.alert("Could not save your session on this device."));
  if (!s) void stopBackground().catch(() => Alert.alert("Check background location in system settings."));
}
export default function Convoy() {
  const { invite } = useLocalSearchParams<{ invite?: string }>();
  const [client] = useState(() => new RoomClient(origin, remember));
  const { board, session, error, offline } = useSyncExternalStore(
    client.subscribe,
    client.snapshot,
    client.snapshot,
  );
  const { send } = client;
  const [mode, setMode] = useState<Mode>("off");
  const [waiting, setWaiting] = useState(false);
  const [loading, setLoading] = useState(true);
  const watch = useRef<Location.LocationSubscription | null>(null);
  const generation = useRef<symbol | null>(null);
  const me = board?.people.find((p) => p.id === session?.me);
  useEffect(() => {
    let mounted = true;
    void getSession()
      .then(async (saved) => {
        if (!mounted || !saved) return;
        client.resume(saved);
        if ((await inBackground(saved)) && mounted && client.snapshot().session === saved)
          setMode("background");
      })
      .catch(() => client.error("Could not restore the last session."))
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [client]);
  useEffect(() => {
    if (!session) return;
    const refresh = () => {
      if (AppState.currentState === "active") void send({ action: "read" });
    };
    const timer = setInterval(refresh, 5000);
    const sub = AppState.addEventListener("change", refresh);
    return () => {
      generation.current = null;
      clearInterval(timer);
      sub.remove();
      watch.current?.remove();
      watch.current = null;
    };
  }, [session, send]);

  async function begin(background: boolean) {
    if (!session || waiting || mode !== "off") return;
    const run = Symbol();
    generation.current = run;
    const current = () => run === generation.current && client.snapshot().session === session;
    setWaiting(true);
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted)
        return client.error("Allow location in settings to share.");
      if (!current()) return;
      if (background && !(await Location.requestBackgroundPermissionsAsync()).granted)
        return client.error("Background access declined. You can still share while the app is open.");
      if (!current()) return;
      const lease = (await send({ action: "share" }))?.lease;
      if (!lease || !current()) return;
      if (background) {
        await startBackground({ session, lease });
        if (!current()) {
          await stopBackground();
          return;
        }
        setMode("background");
        // Do not block Stop while the phone waits for its first fix.
        void Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
          .then((p) => {
            if (current()) void send({ action: "fix", fix: asFix(p), lease });
          })
          .catch(() => {
            if (current()) client.error("Waiting for your first location update.");
          });
      } else {
        let next = 0;
        const location = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 0 },
          (p) => {
            if (p.timestamp < next || !current()) return;
            const fix = asFix(p);
            next = fix.at + nextInterval(fix);
            void send({ action: "fix", fix, lease });
          },
        );
        if (!current()) {
          location.remove();
          return;
        }
        watch.current = location;
        setMode("screen");
      }
    } catch {
      if (current())
        client.error(
          background
            ? "Background sharing needs location access in an installed app. Try sharing while the app is open."
            : "Could not start sharing. Check location access.",
        );
    } finally {
      setWaiting(false);
    }
  }
  async function pause() {
    generation.current = null;
    watch.current?.remove();
    watch.current = null;
    setWaiting(true);
    let failed = false;
    try {
      if (mode === "background") await stopBackground();
    } catch {
      failed = true;
    }
    const cleared = await send({ action: "pause" });
    if (!failed) setMode("off");
    if (failed)
      client.error("Could not confirm background tracking stopped. Check location access in Settings.");
    else if (!cleared && client.snapshot().session) client.error("Reconnect to clear your last location.");
    setWaiting(false);
  }
  return (
    <SafeAreaView edges={["top"]} style={ui.root}>
      {loading || (!board && session) ? (
        <View style={[ui.stack, { padding: 22 }]}>
          <Text style={ui.hint}>{offline ? "Reconnecting…" : "Opening convoy…"}</Text>
          {!!error && <Text style={ui.warning}>{error}</Text>}
          {(offline || !!error) && (
            <Button
              label="Forget this session"
              press={() => {
                client.reset();
                setMode("off");
              }}
            />
          )}
        </View>
      ) : board && me ? (
        <ConvoyRoom
          key={board.room}
          board={board}
          me={me}
          client={client}
          origin={origin}
          mode={mode}
          waiting={waiting}
          begin={begin}
          pause={pause}
        />
      ) : (
        <ConvoyStart key={invite} invite={invite} client={client} onEnter={() => setMode("off")} />
      )}
    </SafeAreaView>
  );
}
