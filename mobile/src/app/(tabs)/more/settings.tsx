import { useState } from "react";
import { router } from "expo-router";
import { LocateFixed, ReceiptText } from "lucide-react-native";
import { MorePage } from "@/components/MorePage";
import { MapSettings, SettingToggle } from "@/components/MapSettings";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { View } from "@/components/ui/view";
import { usePreferences } from "../../../preferences";
import { useRide } from "../../../ride-context";
import { ui } from "@/components/DemoScreenFrame";
import { colors } from "../../../theme";

export default function SettingsScreen() {
  const { prefs, update, storageError } = usePreferences();
  const ride = useRide();
  const [locating, setLocating] = useState(false);
  const [failed, setFailed] = useState(false);
  async function locate() {
    setLocating(true);
    const place = await ride.useCurrentLocation();
    setLocating(false);
    setFailed(!place);
    if (place) {
      ride.setDestination(null);
      router.navigate("/");
    }
  }
  return <MorePage title="Settings" subtitle={storageError ? "Changes apply to this session only." : "Preferences are saved on this device."}>
    <Text style={[ui.section, { marginTop: 24 }]}>MAP & TRAFFIC</Text>
    <MapSettings/>
    <View style={{ gap: 12, marginTop: 10 }}>
      <Text style={ui.section}>PICKUP & PRIVACY</Text>
      <Card style={{ gap: 10, padding: 15 }}>
        <Text style={ui.bold}>Pickup location</Text>
        <Text style={ui.muted}>{ride.pickup.title}</Text>
        {ride.trip ? <Text style={ui.muted}>Close your current trip to change pickup.</Text> :
          <Button loading={locating} disabled={ride.busy} icon={LocateFixed} onPress={locate} variant="secondary">Use my location</Button>}
        {failed && !ride.trip && <Text style={ui.muted}>Location unavailable. Search for a pickup in Ride.</Text>}
      </Card>
      <Card style={{ paddingHorizontal: 15, paddingTop: 4, paddingBottom: 14, gap: 5 }}>
        <SettingToggle label="Save ride receipts" icon={ReceiptText} tint={colors.green} value={prefs.history}
          onChange={history => update({ history })}/>
        <Text style={ui.muted}>Keep up to 20 receipts on this phone. Turning this off keeps existing receipts.</Text>
        <Button variant="outline" onPress={() => router.navigate("/activity")}>Manage ride history</Button>
      </Card>
    </View>
  </MorePage>;
}
