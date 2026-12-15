import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { describe, statuses, type Board, type Person, type Update } from "../../shared/convoy";
import type { RoomClient } from "../../shared/convoy-client";
import { ConvoyMap } from "./ConvoyMap";
import { Button, Field, mint, Row, Sheet, ui } from "./ConvoyControls";

const titles = {
  location: "Share your location",
  status: "My status",
  people: "People",
  trip: "Trip options",
  stop: "Next stop",
};
type Panel = keyof typeof titles;
export type Mode = "off" | "screen" | "background";
type Props = {
  board: Board;
  me: Person;
  client: RoomClient;
  origin: string;
  mode: Mode;
  waiting: boolean;
  begin: (background: boolean) => void;
  pause: () => void;
};
function confirm(title: string, message: string, action: string, run: () => void) {
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: action, style: "destructive", onPress: run },
  ]);
}
export function ConvoyRoom({ board, me, client, origin, mode, waiting, begin, pause }: Props) {
  const [panel, setPanel] = useState<Panel>();
  const [stop, setStop] = useState("");
  const [selected, setSelected] = useState("");
  const { busy, error, offline } = client.snapshot();
  const { height, fontScale, width } = useWindowDimensions();
  const owner = me.role === "Lead",
    viewer = me.role === "Viewer";
  const active = mode !== "off";
  const locked = waiting || busy;
  const time = new Date(board.expires).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const count = board.people.length;
  const onMap = board.people.filter((p) => p.fix).length;
  const status = me.status ?? "Ready";
  function close() {
    setPanel(undefined);
    setSelected("");
  }
  function editStop() {
    setStop(board.stop?.name ?? "");
    setPanel("stop");
  }
  async function update(u: Update) {
    if (await client.send(u)) close();
  }
  function invite() {
    if (!board.invite) return;
    void Share.share({ message: origin + "/convoy#" + board.invite }).catch(() =>
      client.error("Could not open the share menu."),
    );
  }
  const content = (
    <>
      <View style={[ui.row, styles.header]}>
        <View style={ui.grow}>
          <Text accessibilityRole="header" numberOfLines={1} style={ui.title}>
            {board.title}
          </Text>
          <Text style={ui.hint} numberOfLines={1}>
            {board.destination ? board.destination + " · " : ""}Ends {time}
          </Text>
        </View>
        {owner && (
          <Pressable
            accessibilityRole="button"
            disabled={!board.invite}
            style={styles.invite}
            onPress={invite}
          >
            <Text style={[ui.label, { color: mint }]}>Invite</Text>
          </Pressable>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Trip options"
          style={styles.more}
          onPress={() => setPanel("trip")}
        >
          <Text style={[ui.label, { fontSize: 20, letterSpacing: 1 }]}>•••</Text>
        </Pressable>
      </View>
      {!!error && !panel && (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Dismiss message"
          onPress={() => client.error("")}
        >
          <Text accessibilityLiveRegion="polite" style={ui.warning}>
            {error} ×
          </Text>
        </Pressable>
      )}
      {offline && <Text style={ui.warning}>Reconnecting. Showing last known locations.</Text>}
      {board.regroup && (
        <Text accessibilityLiveRegion="polite" style={ui.warning}>
          The trip lead has asked everyone to regroup.
        </Text>
      )}
      {!!board.stop && (
        <Pressable
          accessibilityRole={owner ? "button" : "text"}
          disabled={!owner}
          onPress={editStop}
          style={[ui.row, ui.rule, styles.stop]}
        >
          <View style={[styles.dot, { backgroundColor: "#ffb957" }]} />
          <Text style={ui.hint}>Next stop</Text>
          <Text numberOfLines={1} style={[ui.label, ui.grow]}>
            {board.stop.name}
          </Text>
          {owner && <Text style={{ color: mint }}>Edit</Text>}
        </Pressable>
      )}
      <ConvoyMap board={board} viewer={viewer} />
      <View style={styles.dock}>
        {viewer ? (
          <Text style={ui.hint}>View only · Your location is private</Text>
        ) : (
          <View style={ui.row}>
            <View style={[styles.dot, { backgroundColor: active ? mint : "#8b9991" }]} />
            <View style={ui.grow} accessibilityLiveRegion="polite">
              <Text style={ui.label}>
                {waiting
                  ? active || me.fix
                    ? "Clearing location…"
                    : "Starting location…"
                  : active
                    ? "Sharing location"
                    : "Location off"}
              </Text>
              <Text style={ui.hint}>
                {mode === "screen"
                  ? "While the app is open"
                  : mode === "background"
                    ? "Even when the screen locks"
                    : me.fix
                      ? "Last location still visible"
                      : "Only you can turn it on"}
              </Text>
            </View>
            {active || me.fix ? (
              <Button label={active ? "Stop" : "Clear location"} danger press={pause} disabled={locked} />
            ) : (
              <Button label="Share location" primary disabled={locked} press={() => setPanel("location")} />
            )}
          </View>
        )}
        <View style={[ui.row, ui.rule, { paddingTop: 10, alignItems: "stretch" }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"People, " + count + " members, " + onMap + " on map"}
            style={styles.tile}
            onPress={() => setPanel("people")}
          >
            <Text style={ui.hint}>People · {count}</Text>
            <Text style={ui.label}>{onMap} on map ›</Text>
          </Pressable>
          {!viewer && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={"My status, " + status}
              style={styles.tile}
              onPress={() => setPanel("status")}
            >
              <Text style={ui.hint}>My status</Text>
              <Text style={ui.label}>{status} ›</Text>
            </Pressable>
          )}
        </View>
      </View>
    </>
  );
  // Keep the map's pan gesture independent of scrolling on typical phones.
  const compact = height < 630 || fontScale > 1.2 || width < 340 || !!error || offline || board.regroup;
  return (
    <>
      {compact ? <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{content}</ScrollView> : content}
      {panel && (
        <Sheet title={titles[panel]} close={close} error={error}>
          {panel === "location" && (
            <View style={ui.stack}>
              <Text style={ui.hint}>
                X1 Kashmir collects your location to show your position and recent route to everyone in this
                convoy. Anyone with the invite link can join.
              </Text>
              <Button
                label="Share while app is open"
                primary
                disabled={locked}
                press={() => {
                  close();
                  begin(false);
                }}
              />
              <View style={ui.rule} />
              <Text style={ui.hint}>
                Background sharing keeps collecting and sharing your location even when the app is closed or
                not in use, until you stop or the trip ends.
              </Text>
              <Button
                label="Share in background"
                disabled={locked}
                press={() => {
                  close();
                  begin(true);
                }}
              />
              <Text style={ui.hint}>Tap Stop to remove your location and trail from the group map.</Text>
            </View>
          )}
          {panel === "status" && (
            <>
              <Text style={ui.hint}>Choose what others see next to your name.</Text>
              {statuses.map((s) => (
                <Row
                  key={s}
                  label={s}
                  disabled={busy}
                  selected={s === status}
                  press={() => (s === status ? close() : void update({ action: "status", status: s }))}
                />
              ))}
            </>
          )}
          {panel === "people" && (
            <>
              <Text style={ui.hint}>
                {count} of 20 members · {onMap} on the map
              </Text>
              {board.people.map((p) => {
                const manage = owner && p.id !== me.id;
                const expanded = manage && p.id === selected;
                const name = p.name + (p.id === me.id ? " (you)" : "");
                const info = (
                  <>
                    <View style={styles.avatar}>
                      <Text style={[ui.label, { color: mint }]}>{Array.from(p.name)[0]?.toUpperCase()}</Text>
                    </View>
                    <View style={ui.grow}>
                      <Text style={ui.label}>{name}</Text>
                      <Text style={ui.hint}>
                        {p.role === "Viewer"
                          ? "Viewer"
                          : p.role + " · " + p.vehicle + " · " + (p.status ?? "Ready")}
                      </Text>
                      {p.role !== "Viewer" && <Text style={ui.hint}>{describe(p, board)}</Text>}
                    </View>
                  </>
                );
                return (
                  <View key={p.id} style={{ paddingTop: 10 }}>
                    {manage ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={"Manage " + name}
                        accessibilityState={{ expanded }}
                        style={[ui.option, ui.rule]}
                        onPress={() => setSelected(expanded ? "" : p.id)}
                      >
                        {info}
                        <Text style={ui.hint}>{expanded ? "Hide" : "Manage"}</Text>
                      </Pressable>
                    ) : (
                      <View style={[ui.option, ui.rule]}>{info}</View>
                    )}
                    {expanded && (
                      <>
                        {p.role !== "Viewer" && (
                          <Row
                            label={p.role === "Sweeper" ? "Remove sweeper role" : "Make sweeper"}
                            hint="The sweeper stays at the back of the group."
                            disabled={busy}
                            press={() => void update({ action: "sweeper", target: p.id })}
                          />
                        )}
                        <Row
                          label="Remove from convoy"
                          danger
                          disabled={busy}
                          press={() =>
                            confirm(
                              "Remove " + p.name + "?",
                              "The old invitation will stop working.",
                              "Remove",
                              () => void update({ action: "remove", target: p.id }),
                            )
                          }
                        />
                      </>
                    )}
                  </View>
                );
              })}
            </>
          )}
          {panel === "trip" && (
            <>
              <Text style={ui.hint}>
                {[board.title, board.destination, "Ends " + time].filter(Boolean).join(" · ")}
              </Text>
              {board.stop && <Text style={ui.hint}>Next stop · {board.stop.name}</Text>}
              {owner && (
                <>
                  <Row label={board.stop ? "Edit next stop" : "Set next stop"} press={editStop} />
                  <Row
                    label={board.regroup ? "Cancel regroup" : "Ask everyone to regroup"}
                    disabled={busy}
                    press={() => void update({ action: "regroup" })}
                  />
                  <Row
                    label="Replace invite link"
                    hint="Anyone with the current link can join."
                    disabled={busy}
                    press={() =>
                      confirm(
                        "Replace invite link?",
                        "The old link will stop working. Current members can stay.",
                        "Replace",
                        () => void update({ action: "rotate" }),
                      )
                    }
                  />
                </>
              )}
              <View style={[ui.rule, { marginTop: 10 }]} />
              <Row
                label={owner ? "End convoy" : "Leave convoy"}
                disabled={locked}
                danger
                press={() =>
                  owner
                    ? confirm(
                        "End convoy for everyone?",
                        "This deletes all shared locations and closes the map.",
                        "End convoy",
                        () => void update({ action: "end" }),
                      )
                    : confirm(
                        "Leave convoy?",
                        "Your location will be removed. You’ll need an invite to return.",
                        "Leave",
                        () => void update({ action: "leave" }),
                      )
                }
              />
            </>
          )}
          {panel === "stop" && (
            <View style={ui.stack}>
              <Field
                label="Meeting point"
                value={stop}
                set={setStop}
                limit={60}
                placeholder="e.g. Station entrance"
              />
              <Button
                primary
                label="Share place name"
                disabled={busy || !stop.trim()}
                press={() => void update({ action: "stop", name: stop.trim() })}
              />
              {me.fix && board.now - me.fix.at <= 75000 ? (
                <Button
                  label="Pin at my location"
                  disabled={busy || !stop.trim()}
                  press={() => void update({ action: "stop", name: stop.trim(), pin: true })}
                />
              ) : (
                <Text style={ui.hint}>Share your live location to pin this stop on the map.</Text>
              )}
              {board.stop && (
                <Row
                  label="Clear next stop"
                  danger
                  disabled={busy}
                  press={() => void update({ action: "stop" })}
                />
              )}
            </View>
          )}
        </Sheet>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  more: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  invite: {
    borderRadius: 22,
    paddingHorizontal: 16,
    minHeight: 44,
    justifyContent: "center",
    backgroundColor: "#153327",
  },
  stop: { paddingHorizontal: 16, minHeight: 46, paddingVertical: 8, backgroundColor: "#161e1a" },
  dock: { paddingHorizontal: 16, paddingVertical: 14, gap: 13, backgroundColor: "#101512" },
  tile: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: "#1b241f",
    gap: 3,
    justifyContent: "center",
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#1b392b",
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
