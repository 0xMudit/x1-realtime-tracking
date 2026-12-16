import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Image, Keyboard, KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeft, ArrowUpRight, Check, CircleDot, LocateFixed, MapPin, Navigation, RotateCw, Search } from "lucide-react-native";
import { usePreferences } from "../../preferences";
import { useGoogleAccount } from "../../google-account";
import { DemoScreenFrame, ui } from "@/components/DemoScreenFrame";
import { TripDetails } from "@/components/TripDetails";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { View } from "@/components/ui/view";
import { useRide, type Place } from "../../ride-context";
import { webOrigin } from "../../web-origin";
import { colors } from "../../theme";
import { labels } from "../../../../shared/journey";

const options = [
  ["cab","Cab","4 seats",require("../../../assets/cab-3d.webp")],
  ["auto","Auto","3 seats",require("../../../assets/auto-3d.webp")],
  ["bike","Bike","1 seat",require("../../../assets/bike-3d.webp")],
  ["bus","Shuttle","8 seats",require("../../../assets/bus-3d.webp")],
] as const;
type Field="pickup"|"destination";

function Booking({editing,finishEdit}:{editing:Field|null;finishEdit:()=>void}) {
  const ride = useRide();
  const [field,setField] = useState<Field|null>(editing);
  const input = useRef<ComponentRef<typeof Input>>(null);
  const [query,setQuery] = useState(() => editing ? ride[editing]?.title ?? "" : "");
  const [matches,setMatches] = useState<Place[]>([]);
  const [message,setMessage] = useState("");
  const [revision,retry] = useState(0);
  const [locating,locate] = useState(false);
  const bias = ride.pickup.coordinate;
  useEffect(()=>{
    if (!field || query.trim().length < 3) return;
    const controller=new AbortController();
    let active=true;
    const timeout=setTimeout(()=>controller.abort(),10000);
    const timer=setTimeout(async()=>{
      try {
        const params=new URLSearchParams({q:query.trim(),lat:String(bias.latitude),lon:String(bias.longitude),scope:field==="pickup"?"discover":"nearby"});
        const response=await fetch(webOrigin+"/api/geo/search?"+params,{signal:controller.signal});
        if(!response.ok) throw Error();
        const data=await response.json() as {features:{geometry:{coordinates:[number,number]};properties:{name?:string;street?:string;city?:string;state?:string}}[]};
        const results=data.features.slice(0,5).map(({geometry,properties:p})=>({
          title:p.name||p.street||p.city||query,subtitle:[p.city,p.state].filter(Boolean).join(", "),
          coordinate:{latitude:geometry.coordinates[1],longitude:geometry.coordinates[0]},
        }));
        if(active){ setMatches(results);setMessage(results.length?"":"No places found. Try a nearby landmark."); }
      } catch { if(active)setMessage("Search unavailable. Tap to retry."); }
      finally {clearTimeout(timeout);}
    },300);
    return ()=>{active=false;clearTimeout(timeout);clearTimeout(timer);controller.abort();};
  },[field,query,bias,revision]);
  function edit(next:Field,text:string) {
    setField(next);setQuery(text);setMatches([]);setMessage(text.trim().length<3?"Enter at least three characters":"Searching…");
  }
  function closeSearch() {
    Keyboard.dismiss();
    setField(null);
    finishEdit();
  }
  function choose(place:Place) {
    if(field==="pickup"){ride.setPickup(place);ride.setDestination(null);}
    else {ride.setDestination(place);ride.showNotice("Finding a road route…");}
    closeSearch();
  }
  async function current() {
    locate(true);
    const place=await ride.useCurrentLocation();
    locate(false);
    if(place){ride.setDestination(null);closeSearch();}
  }
  const popular = !ride.destination && ride.pickup.subtitle==="New Delhi" && <View style={{gap:6}}>
    <Text style={ui.section}>POPULAR IN DELHI</Text>
    {([["India Gate",28.6129,77.2295],["Red Fort",28.6562,77.241],["Lodhi Garden",28.5931,77.2197]] as const).map(([title,latitude,longitude])=>
      <Pressable key={title} style={s.place} onPress={()=>choose({title,coordinate:{latitude,longitude}})}><MapPin size={18} color={colors.green}/><Text style={ui.bold}>{title}</Text></Pressable>)}
  </View>;
  // Keep the active field outside the map sheet and above the scrollable results.
  if(field) return <Modal visible animationType="fade" onRequestClose={closeSearch} onShow={()=>input.current?.focus()}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
      <KeyboardAvoidingView behavior="padding" style={{flex:1}}>
        <View style={s.searchHeader}>
          <Button size="icon" variant="ghost" icon={ArrowLeft} label="Cancel search" onPress={closeSearch}/>
          <Text style={ui.title}>{field==="pickup"?"Set pickup":"Where to?"}</Text>
        </View>
        <View style={{paddingHorizontal:18}}>
          <Input ref={input} variant="outline" icon={field==="pickup"?CircleDot:MapPin}
            accessibilityLabel={field==="pickup"?"Pickup":"Drop-off"} placeholder="Search a place or station"
            selectTextOnFocus autoCorrect={false} value={query} onChangeText={text=>edit(field,text)}
            rightComponent={query.length>0?<Button size="sm" variant="ghost" onPress={()=>{edit(field,"");input.current?.focus();}}>Clear</Button>:undefined}/>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.results}>
          {field==="pickup" && <Button variant="secondary" icon={LocateFixed} loading={locating} onPress={current}>Use my location</Button>}
          {query.trim().length<3 ? <>
            {field==="destination" && popular}
            <Text style={ui.muted}>Enter at least three characters to search.</Text>
          </> : !!message && <Pressable onPress={()=>retry(n=>n+1)}><Text style={ui.muted}>{message}</Text></Pressable>}
          {matches.map((place,i)=><Pressable key={i} onPress={()=>choose(place)} style={s.place}>
            <Navigation size={18} color={colors.green}/><View style={{flex:1}}><Text numberOfLines={1} style={ui.bold}>{place.title}</Text>
            {!!place.subtitle && <Text numberOfLines={1} style={ui.muted}>{place.subtitle}</Text>}</View>
          </Pressable>)}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
  return <>
    {(["pickup","destination"] as const).map(kind=><Pressable key={kind} accessibilityRole="button"
      style={[ui.row,ui.card]} onPress={()=>edit(kind,ride[kind]?.title??"")}>
      {kind==="pickup"?<CircleDot size={18} color={colors.green}/>:<MapPin size={18} color={colors.text}/>}
      <View style={{flex:1}}><Text style={ui.muted}>{kind==="pickup"?"Pickup":"Drop-off"}</Text>
        <Text numberOfLines={1} style={ui.bold}>{ride[kind]?.title??"Where to?"}</Text></View>
      <ArrowUpRight size={16} color={colors.muted}/>
    </Pressable>)}
      <Text style={ui.muted}>{ride.notice}</Text>
      {popular}
      {ride.destination && !ride.quoteFares && ride.notice.startsWith("No road") && <Button icon={RotateCw} variant="outline" onPress={ride.retry}>Retry route</Button>}
      {ride.quoteFares && <>
      <View style={s.grid}>{options.map(([kind,label,seats,art])=>{
        const selected=kind===ride.vehicle;
        return <Pressable key={kind} disabled={ride.busy} accessibilityRole="radio" accessibilityState={{checked:selected}} onPress={()=>ride.setVehicle(kind)} style={[s.tile,selected&&s.selected]}>
          <Image source={art} resizeMode="contain" style={{width:58,height:40}}/>
          {selected && <Check size={18} color={colors.green} style={s.check}/>}
          <View style={s.line}><Text style={ui.bold}>{label}</Text><Text style={ui.bold}>{ride.quoteFares?"₹"+ride.quoteFares[kind]:""}</Text></View>
          <Text style={ui.muted}>{seats}</Text>
        </Pressable>;
      })}</View>
      <Button disabled={!ride.quoteFares || locating} loading={ride.busy} onPress={ride.bookRide}>
        {ride.quotedFare ? "Confirm "+ride.vehicle+"  ·  ₹"+ride.quotedFare : "Choose a destination"}
      </Button>
      </>}
  </>;
}

export default function PassengerScreen() {
  const ride=useRide();
  const {prefs}=usePreferences();
  const {user}=useGoogleAccount();
  const displayName=user ? user.displayName : prefs.name;
  const [open,setOpen]=useState(false);
  const [editing,edit]=useState<Field|null>(null);
  function show(field:Field|null){edit(field);setOpen(true);}
  const home=!ride.trip && !ride.destination;
  const preview=home ? <View style={s.home}>
    <View style={s.handle}/>
    <View style={ui.row}>
      <View style={{flex:1,gap:5}}>
        <Text style={ui.title} numberOfLines={1}>{!displayName || displayName==="Guest passenger"?"Find a ride":"Hi, "+displayName.split(" ")[0]}</Text>
        <Pressable onPress={()=>show("pickup")} accessibilityLabel="Change pickup" style={s.pickup} hitSlop={6}>
          <CircleDot size={15} color={colors.green}/><Text numberOfLines={1} style={[ui.muted,{flexShrink:1}]}>{ride.pickup.title}</Text><ArrowUpRight size={14} color={colors.muted}/>
        </Pressable>
      </View>
      <Button variant="secondary" size="icon" icon={LocateFixed} label="Use my location for pickup" onPress={async()=>{const place=await ride.useCurrentLocation();show(place?"destination":"pickup");}}/>
    </View>
    <Pressable accessibilityRole="button" onPress={()=>show("destination")} style={({pressed})=>[s.search,pressed&&{opacity:.8}]}>
      <Search size={22} color="#121714"/><Text style={s.prompt}>Where to?</Text>
      <View style={s.go}><ArrowUpRight size={21} color="#052016"/></View>
    </Pressable>
    <View style={s.services}>{options.map(([kind,label,,art])=><Pressable key={kind} style={s.service} onPress={()=>{ride.setVehicle(kind);show("destination");}}>
      <Image source={art} resizeMode="contain" style={{width:54,height:36}}/><Text style={s.serviceText}>{label}</Text>
    </Pressable>)}</View>
  </View> : null;
  const [collapsedStage,setCollapsedStage]=useState("");
  const checkout=ride.trip?.access==="owner" && (ride.stage==="checkout" || ride.stage==="complete");
  const step=ride.rideId+ride.stage;
  const expanded=checkout ? collapsedStage!==step : open;
  function toggle(){
    if (checkout) setCollapsedStage(expanded?step:"");
    else {edit(null);setOpen(!open);}
  }
  return <DemoScreenFrame section="Passenger" title={ride.trip?labels[ride.trip.stage]:ride.destination?"Choose a ride":"Where to?"}
    summary={ride.trip ? ride.driver.name+"  ·  "+ride.driver.plate+"  ·  ₹"+ride.tripFare : ride.pickup.title+"  →  "+(ride.destination?.title??"Add drop-off")}
    preview={preview} expanded={expanded} toggle={toggle}>
    {ride.trip ? <TripDetails onFinish={()=>{edit(null);setOpen(false);}}/> : <Booking editing={editing} finishEdit={()=>edit(null)}/>}
  </DemoScreenFrame>;
}
const s=StyleSheet.create({
  searchHeader:{flexDirection:"row",alignItems:"center",gap:8,padding:10},
  results:{padding:20,gap:12},
  home:{paddingHorizontal:20,paddingTop:10,paddingBottom:15,gap:15},
  handle:{alignSelf:"center",height:4,width:38,borderRadius:4,backgroundColor:"#48514c"},
  pickup:{flexDirection:"row",gap:6,alignItems:"center",minHeight:24},
  search:{flexDirection:"row",alignItems:"center",backgroundColor:"#f4f7f5",paddingLeft:17,paddingRight:10,gap:12,height:60,borderRadius:20},
  prompt:{fontSize:19,fontWeight:"600",color:"#151916",flex:1,letterSpacing:-.4},
  go:{backgroundColor:colors.green,borderRadius:14,width:40,height:40,alignItems:"center",justifyContent:"center"},
  services:{flexDirection:"row",gap:9},
  service:{flex:1,backgroundColor:"#1e2421",borderRadius:16,paddingVertical:9,gap:4,alignItems:"center"},
  serviceText:{fontSize:13,fontWeight:"600",color:"#e8efe9"},
  place:{flexDirection:"row",gap:14,alignItems:"center",minHeight:48},
  grid:{flexDirection:"row",flexWrap:"wrap",gap:10},
  tile:{flexBasis:"46%",flexGrow:1,borderWidth:1,borderColor:colors.line,borderRadius:17,backgroundColor:"#1a1e1c",padding:12,gap:2},
  selected:{backgroundColor:"#152e22",borderColor:colors.green},
  line:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:4},
  check:{position:"absolute",top:14,right:12},
});
