import { useState } from "react";
import { ScrollView, Text, View, Pressable } from "react-native";
import { invitation, vehicles } from "../../shared/convoy";
import type { RoomClient } from "../../shared/convoy-client";
import { ui, Button, Row, Field, mint } from "./ConvoyControls";

export function ConvoyStart({
  invite,
  client,
  onEnter,
}: {
  invite?: string;
  client: RoomClient;
  onEnter: () => void;
}) {
  const [join, setJoin] = useState(!!invite);
  const [code, setCode] = useState(invite ?? "");
  const [custom, setCustom] = useState(false);
  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [name, setName] = useState("");
  const [vehicle, setVehicle] = useState(invite ? "Viewer" : "Car");
  const { busy, error } = client.snapshot();
  function enter() {
    if (join && !invitation(code)) return client.error("Paste the complete invitation link or code.");
    onEnter();
    void client.send({
      action: join ? "join" : "create",
      name: name.trim() || undefined,
      vehicle,
      ...(join
        ? { invite: invitation(code) }
        : { title: title.trim() || undefined, destination: destination.trim() || undefined }),
    });
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        padding: 22,
        paddingTop: 40,
        gap: 16,
        width: "100%",
        maxWidth: 540,
        alignSelf: "center",
      }}
    >
      <Text style={ui.kicker}>X1 CONVOY</Text>
      <Text style={[ui.title, { fontSize: 30 }]}>{join ? "Join a convoy" : "Travel together"}</Text>
      <Text style={ui.hint}>
        {join
          ? "See your group on one map. Your location stays private until you choose to share."
          : "Start a group map and send the link to friends. It closes after 8 hours. Everyone starts with location off."}
      </Text>
      {join && (
        <>
          <Field
            label="Invitation link or code"
            value={code}
            set={setCode}
            limit={240}
            placeholder="Paste your invitation"
          />
          <View style={ui.row}>
            {["Viewer", "Traveller"].map((v) => (
              <View style={ui.grow} key={v}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: (v === "Viewer") === (vehicle === "Viewer") }}
                  onPress={() => setVehicle(v === "Viewer" ? "Viewer" : "Car")}
                  style={[
                    ui.button,
                    (v === "Viewer") === (vehicle === "Viewer") && {
                      backgroundColor: "#153e2c",
                      borderWidth: 1,
                      borderColor: mint,
                    },
                  ]}
                >
                  <Text style={ui.label}>{v}</Text>
                </Pressable>
              </View>
            ))}
          </View>
          <Text style={ui.hint}>
            {vehicle === "Viewer"
              ? "View only. Choose Traveller to share your location or update your status."
              : "You can share your location and update your status after joining."}
          </Text>
        </>
      )}
      <View style={ui.rule}>
        <Row
          label={custom ? "Hide optional details" : "Optional details"}
          hint={!custom ? [name.trim() || (join ? "Guest" : "Trip lead"), vehicle].join(" · ") : undefined}
          press={() => setCustom(!custom)}
        />
        {custom && (
          <View style={ui.stack}>
            <Field
              label="Your name"
              value={name}
              set={setName}
              limit={24}
              placeholder={join ? "Guest" : "Trip lead"}
            />
            {!join && (
              <>
                <Field label="Trip name" value={title} set={setTitle} placeholder="Road trip" />
                <Field label="Destination" value={destination} set={setDestination} limit={72} />
              </>
            )}
            {vehicle !== "Viewer" && (
              <>
                <Text style={ui.hint}>Your vehicle</Text>
                <View style={[ui.row, { flexWrap: "wrap" }]}>
                  {vehicles
                    .filter((v) => v !== "Viewer")
                    .map((v) => (
                      <Pressable
                        key={v}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: v === vehicle }}
                        onPress={() => setVehicle(v)}
                        style={[
                          ui.button,
                          { flexGrow: 1, paddingHorizontal: 10 },
                          v === vehicle && { backgroundColor: "#17452f" },
                        ]}
                      >
                        <Text style={[ui.label, v === vehicle && { color: mint }]}>{v}</Text>
                      </Pressable>
                    ))}
                </View>
              </>
            )}
          </View>
        )}
      </View>
      {!!error && (
        <Text accessibilityLiveRegion="polite" style={ui.warning}>
          {error}
        </Text>
      )}
      <Button
        label={busy ? "Connecting…" : join ? "Join convoy" : "Start convoy"}
        primary
        disabled={busy}
        press={enter}
      />
      <Button
        label={join ? "Start a new convoy" : "Join with an invitation"}
        disabled={busy}
        press={() => {
          setJoin(!join);
          setVehicle(join ? "Car" : "Viewer");
          setCustom(false);
          client.error("");
        }}
      />
    </ScrollView>
  );
}
