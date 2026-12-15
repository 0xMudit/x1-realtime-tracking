import { ConfirmAction } from "@/components/ConfirmAction";
import { MorePage } from "@/components/MorePage";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Text } from "@/components/ui/text";
import { usePreferences } from "../../preferences";
import { useRide } from "../../ride-context";
import { router } from "expo-router";
import { labels } from "../../../../shared/journey";
import { paymentLabel, rupees } from "../../../../shared/checkout";
import { ui } from "@/components/DemoScreenFrame";

export default function History() {
  const { prefs, update } = usePreferences();
  const ride=useRide();
  return <MorePage root title="Activity" subtitle={prefs.history ? "Your current ride and recent receipts" : "Saving new receipts is off in Settings."}>
    {ride.trip && !ride.ended && <Card style={{marginTop:18,gap:12}}><Text style={ui.bold}>{labels[ride.trip.stage]}</Text><Text style={ui.muted}>{ride.pickup.title} → {ride.destination?.title}</Text><Button onPress={()=>router.navigate("/")}>View ride</Button></Card>}
    {!prefs.receipts.length && <Card style={{marginTop:18,gap:10}}><Text style={ui.bold}>No saved rides yet</Text><Text style={ui.muted}>Your receipts appear here after checkout.</Text>{!ride.trip && <Button variant="secondary" onPress={()=>router.navigate("/")}>Find a ride</Button>}</Card>}
    {prefs.receipts.map(row => <Card key={row.id} style={{marginVertical:8,gap:5}}>
      <Text style={ui.bold}>X1 {row.vehicle} · {rupees(row.fare)}{row.rating ? "  ·  ★ "+row.rating+"/5" : ""}</Text>
      <Text style={ui.muted}>{paymentLabel(row.method)} · {row.status ?? "paid"} · X1-{row.id.slice(0,8)}</Text>
      <Text style={ui.muted}>{new Date(row.updatedAt).toLocaleString()}</Text>
    </Card>)}
    {!!prefs.receipts.length && <ConfirmAction title="Clear ride history?" action="Clear ride history"
      description="This removes the receipts saved on this phone." keep="Keep receipts" onConfirm={()=>update({receipts:[]})}/>}
  </MorePage>;
}
