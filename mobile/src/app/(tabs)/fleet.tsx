import { useState } from "react";
import { DemoScreenFrame, ui } from "@/components/DemoScreenFrame";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Text } from "@/components/ui/text";
import { View } from "@/components/ui/view";
import { useRide } from "../../ride-context";
import { usePreferences } from "../../preferences";

export default function FleetScreen(){
  const ride=useRide();
  const {prefs}=usePreferences();
  const [open,setOpen]=useState(false);
  const moving=ride.fleet.filter(car=>car.road.length>1 && car.id!==ride.assignedVehicleId);
  return <DemoScreenFrame section="Fleet" title="Fleet activity" expanded={open} toggle={()=>setOpen(!open)}
    summary={moving.length+" moving  ·  "+ride.nearby.length+" within 2 km  ·  "+prefs.speed+"× speed"}>
    <Card style={ui.card}>
      <View style={ui.row}><Text style={[ui.bold,{flex:1}]} numberOfLines={1}>{ride.pickup.title}</Text><Badge variant="secondary">{ride.fleet.length+" vehicles"}</Badge></View>
      {(["cab","auto","bus","bike"] as const).map(kind=><View key={kind} style={ui.row}>
        <Text style={[ui.bold,{flex:1,textTransform:"capitalize"}]}>{kind}</Text>
        <Text style={ui.muted}>{moving.filter(car=>car.type===kind).length} moving · {ride.fleet.filter(car=>car.type===kind).length} total</Text>
      </View>)}
    </Card>
    <Text style={ui.muted}>{ride.assignedVehicleId ? ride.driver.name+" · "+ride.assignedVehicleId+" · "+ride.stage:"No active demo ride"}</Text>
    {ride.fleet.some(car=>car.road.length<2) && <Button variant="secondary" onPress={ride.retry}>Retry road routes</Button>}
    <Button variant="outline" onPress={ride.toggleHeat}>{prefs.heat?"Hide demand heat":"Show demand heat"}</Button>
  </DemoScreenFrame>;
}
