import { useState } from "react";
import { router } from "expo-router";
import { DemoScreenFrame, ui } from "@/components/DemoScreenFrame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { TripDetails } from "@/components/TripDetails";
import { useRide } from "../../ride-context";
import { labels } from "../../../../shared/journey";

export default function DriverScreen() {
  const ride=useRide();
  const [link,setLink]=useState("");
  const [open,setOpen]=useState(true);
  return <DemoScreenFrame section="Driver" title={ride.trip?labels[ride.trip.stage]:"Join a ride"}
    summary={ride.trip?ride.driver.name+" · "+ride.driver.plate:"Use a driver invite or book as a passenger."} expanded={open} toggle={()=>setOpen(!open)}>
    {ride.trip?<TripDetails driver/>:<>
      <Input value={link} onChangeText={setLink} placeholder="Paste driver invite link" accessibilityLabel="Driver invite" autoCapitalize="none" autoCorrect={false}/>
      <Button disabled={!link.trim()} loading={ride.busy} onPress={()=>ride.openTrip(link)}>Open trip</Button>
      {!!link && <Text style={ui.muted}>{ride.notice}</Text>}
      <Button variant="outline" onPress={()=>router.navigate("/")}>Open passenger view</Button>
    </>}
  </DemoScreenFrame>;
}
