import { useState } from "react";
import { Alert } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useGoogleAccount } from "../../google-account";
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
import { ui } from "@/components/DemoScreenFrame";
import { colors } from "../../theme";
import { openingBalance, rupees } from "../../../../shared/checkout";

export default function AccountScreen() {
  const {prefs,update}=usePreferences();
  const ride=useRide();
  const {user, available, busy, run, message}=useGoogleAccount();
  const [name,setName]=useState(prefs.name);
  const [preferred,setPreferred]=useState(prefs.preferred);
  const changed=name.trim()!==prefs.name || preferred!==prefs.preferred;
  const display=user?.displayName || (user ? "Google account" : prefs.name);
  return <MorePage root title="Account" subtitle={user ? "Signed in with Google" : "Guest mode · No sign-in required"}>
    <Card style={{marginTop:18,gap:12}}>
      <View style={ui.row}>
        <Avatar size={46}><AvatarFallback style={{backgroundColor:colors.greenSoft}} textStyle={{color:colors.green,fontSize:22}}>{display.slice(0,1).toUpperCase()}</AvatarFallback></Avatar>
        <View style={{flex:1}}>
          <Text style={ui.bold} numberOfLines={1}>{display}</Text>
          <Text style={ui.muted} selectable>{user?.email || "Sign up or sign in with one Google account."}</Text>
        </View>
      </View>
      {user ? <Button disabled={!!busy} loading={busy==="logout"} variant="secondary" onPress={()=>void run("logout")}>Sign out</Button> :
        <Button accessibilityLabel="Continue with Google" disabled={!available || !!busy} loading={!!busy}
          style={{backgroundColor:"#fff"}} onPress={()=>void run("login")}>
          <Ionicons name="logo-google" size={18} color="#151515" />
          <Text style={{color:"#151515",fontWeight:"600",marginLeft:10}}>Continue with Google</Text>
        </Button>}
      {!!message && <Text accessibilityLiveRegion="polite" style={ui.muted}>{message}</Text>}
      <Text style={ui.muted}>Ride history, preferences and demo credit stay on this device.</Text>
    </Card>
    <Card style={{marginTop:18,gap:6,backgroundColor:"#132c20",borderColor:"#335243"}}>
      <Text style={ui.muted}>X1 Wallet · Demo credit</Text>
      <Text style={[ui.title,{color:colors.green}]}>{rupees(prefs.credit?.balance ?? openingBalance)}</Text>
    </Card>
    <Card style={{marginTop:18,gap:16}}>
      {!user && <Input accessibilityLabel="Guest name" label="Guest name" maxLength={32} value={name} onChangeText={setName}/>}
      <Text style={ui.bold}>Preferred ride</Text>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
        {(["cab","auto","bus","bike"] as const).map(kind=><Button key={kind} variant={kind===preferred?"default":"secondary"} size="sm" onPress={()=>setPreferred(kind)}>{kind[0].toUpperCase()+kind.slice(1)}</Button>)}
      </View>
      <Button disabled={!changed || !name.trim()} onPress={()=>{ update({name:name.trim(),preferred});if(!ride.trip)ride.setVehicle(preferred); }}>{changed?"Save profile":"Saved on device"}</Button>
    </Card>
    <Card style={{marginTop:16,gap:12}}>
      <Button variant="secondary" onPress={()=>router.navigate("/activity")}>Ride history</Button>
      <Button variant="secondary" onPress={()=>router.navigate("/more/settings")}>Settings</Button>
      <Button variant="secondary" onPress={()=>router.navigate("/more/privacy")}>Privacy and support</Button>
      {user && <Button variant="ghost" disabled={!!busy} loading={busy==="delete"} textStyle={{color:colors.red}}
        onPress={()=>Alert.alert("Delete your X1 account?", "This permanently removes your X1 sign-in profile. Your Google account, device data and separate Convoy memberships will stay unchanged.",[
          {text:"Cancel",style:"cancel"}, {text:"Delete X1 account",style:"destructive",onPress:()=>void run("delete")}
        ])}>Delete X1 account</Button>}
    </Card>
  </MorePage>;
}
