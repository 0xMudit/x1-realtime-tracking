import { useState } from "react";
import { Linking } from "react-native";
import { router } from "expo-router";
import { MorePage } from "@/components/MorePage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { View } from "@/components/ui/view";
import { Text } from "@/components/ui/text";
import { Card } from "@/components/ui/card";
import { usePreferences } from "../../preferences";
import { useRide } from "../../ride-context";
import { webOrigin } from "../../web-origin";
import { ui } from "@/components/DemoScreenFrame";
import { colors } from "../../theme";
import { openingBalance, rupees } from "../../../../shared/checkout";

export default function AccountScreen() {
  const {prefs,update}=usePreferences();
  const ride=useRide();
  const [name,setName]=useState(prefs.name);
  const [preferred,setPreferred]=useState(prefs.preferred);
  const changed=name.trim()!==prefs.name || preferred!==prefs.preferred;
  return <MorePage root title="Account" subtitle="Your guest profile is saved on this device.">
    <Card style={{marginTop:18,gap:6,backgroundColor:"#132c20",borderColor:"#335243"}}>
      <Text style={ui.muted}>X1 Wallet · Demo credit</Text>
      <Text style={[ui.title,{color:colors.green}]}>{rupees(prefs.credit?.balance ?? openingBalance)}</Text>
    </Card>
    <Card style={{marginTop:18,gap:16}}>
      <View style={ui.row}>
        <Avatar size={54}><AvatarFallback style={{backgroundColor:colors.greenSoft}} textStyle={{color:colors.green,fontSize:22}}>{prefs.name.slice(0,1).toUpperCase()}</AvatarFallback></Avatar>
        <View style={{flex:1}}><Text style={ui.bold}>{prefs.name}</Text><Text style={ui.muted}>Guest passenger</Text></View>
      </View>
      <Input accessibilityLabel="Display name" label="Display name" maxLength={32} value={name} onChangeText={setName}/>
      <Text style={ui.bold}>Preferred ride</Text>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
        {(["cab","auto","bus","bike"] as const).map(kind=><Button key={kind} variant={kind===preferred?"default":"secondary"} size="sm" onPress={()=>setPreferred(kind)}>{kind[0].toUpperCase()+kind.slice(1)}</Button>)}
      </View>
      <Button disabled={!changed || !name.trim()} onPress={()=>{ update({name:name.trim(),preferred});if(!ride.trip)ride.setVehicle(preferred); }}>{changed?"Save profile":"Saved on device"}</Button>
    </Card>
    <Card style={{marginTop:16,gap:12}}>
      <Button variant="secondary" onPress={()=>router.navigate("/activity")}>Ride history</Button>
      <Button variant="secondary" onPress={()=>router.navigate("/more/settings")}>Settings</Button>
      <Text style={ui.muted}>Wallet sign-in uses a separate browser session. Open X1 in your wallet browser to verify an address.</Text>
      <Button variant="outline" onPress={()=>void Linking.openURL(webOrigin)}>Open X1 in browser</Button>
    </Card>
  </MorePage>;
}
