import { useState } from "react";
import { useWindowDimensions } from "react-native";
import { Share2, CarFront } from "lucide-react-native";
import { labels } from "../../shared/journey";
import { ConfirmAction } from "./ConfirmAction";
import { RideCheckout } from "./RideCheckout";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Input } from "./ui/input";
import { Progress } from "./ui/progress";
import { Text } from "./ui/text";
import { View } from "./ui/view";
import { Separator } from "./ui/separator";
import { DriverAvatar } from "./DriverAvatar";
import { ui } from "./DemoScreenFrame";
import { useRide } from "../src/ride-context";
import { colors } from "../src/theme";

export function TripDetails({driver=false,onFinish}:{driver?:boolean;onFinish?:()=>void}) {
  const ride=useRide();
  const {trip,stage,busy}=ride;
  const [pin,setPin]=useState("");
  const {width,fontScale}=useWindowDimensions();
  if(!trip)return null;
  const owner=trip.access==="owner";
  if (owner && !driver && (stage==="checkout" || stage==="complete"))
    return <RideCheckout key={trip.id} trip={trip} onFinish={onFinish}/>;
  const canDrive=trip.access!=="viewer" && (driver || trip.access==="driver");
  const fraction=stage==="assigned" ? ride.driverProgress : ride.rideProgress;
  const remaining=(stage==="assigned" ? trip.candidate.approach : trip.road).distance*(1-fraction);
  const stacked=width/fontScale<360;
  const shareStyle=stacked ? {paddingHorizontal:8} : {flex:1,paddingHorizontal:4};
  return <>
    <Card style={ui.card}>
      <View style={ui.row}>
        <DriverAvatar driver={ride.driver}/>
        <View style={{flex:1,gap:3}}>
          <Text style={ui.bold}>{trip.driver}</Text>
          <Text style={ui.muted}>{ride.driver.car} · {ride.driver.plate}</Text>
        </View>
        <Badge variant="secondary">{"₹"+trip.fare}</Badge>
      </View>
      <Separator/>
      <Text style={ui.muted}>{trip.pickup.name}  →  {trip.destination.name}</Text>
      {(stage==="assigned"||stage==="ride") && <>
        <Progress height={5} value={fraction*100}/>
        <Text style={{fontSize:14,color:colors.green,fontWeight:"600"}}>
          {remaining<1000 ? Math.round(remaining)+" m" : (remaining/1000).toFixed(1)+" km"}
          {stage==="assigned"?" to pickup":" to destination"}
        </Text>
      </>}
      {ride.notice!==labels[trip.stage] && <Text style={ui.muted}>{ride.notice}</Text>}
      {owner && !driver && trip.pin && (stage==="assigned" || stage==="arrived") &&
        <View style={[ui.row,{justifyContent:"space-between"}]}>
          <Text style={ui.muted}>Pickup PIN</Text>
          <Text style={[ui.bold,{letterSpacing:4,color:colors.green}]}>{trip.pin}</Text>
        </View>}
    </Card>
    {stage==="offered" && canDrive && <>
      <Button disabled={busy} onPress={()=>ride.act("accept")}>Accept ride</Button>
      <Button disabled={busy} variant="outline" onPress={()=>ride.act("decline")}>Decline offer</Button>
    </>}
    {stage==="assigned" && canDrive && <Button disabled={busy} onPress={ride.markArrived}>I have arrived</Button>}
    {stage==="arrived" && canDrive && <>
      <Input accessibilityLabel="Pickup PIN" keyboardType="number-pad" maxLength={4} onChangeText={setPin} value={pin} placeholder="Passenger’s 4-digit PIN"/>
      <Button disabled={busy || !/^\d{4}$/.test(pin)} onPress={()=>ride.startRide(pin)}>Verify PIN and start</Button>
    </>}
    {stage==="arrived" && owner && !driver && <Button disabled={busy} onPress={()=>ride.startRide()}>Start demo ride</Button>}
    {stage==="checkout" && (driver || !owner) && <Text style={ui.muted}>Waiting for passenger checkout</Text>}
    {owner && !ride.ended && trip.invites && <View style={{flexDirection:stacked?"column":"row",gap:8}}>
      <Button variant="secondary" icon={Share2} style={shareStyle} textStyle={{fontSize:14}}
        accessibilityLabel="Share read-only tracking link" onPress={()=>ride.share("viewer")}>Share trip</Button>
      <Button variant="outline" icon={CarFront} style={shareStyle} textStyle={{fontSize:14}}
        accessibilityLabel="Share driver invite" onPress={()=>ride.share("driver")}>Driver invite</Button>
    </View>}
    {stage==="complete" && <Text style={ui.bold}>Demo receipt · ₹{trip.fare} · {trip.payment?.status ?? "Complete"}</Text>}
    {ride.ended || !owner ? <Button variant="secondary" onPress={ride.resetRide}>{owner?"Book another ride":"Leave trip"}</Button>
      : stage!=="checkout" && <ConfirmAction disabled={busy} title="Cancel ride?" action="Cancel ride"
        description="This ends the trip for you and your driver." keep="Keep ride" onConfirm={ride.resetRide}/>}
  </>;
}
