import {useEffect,useRef,useState,useSyncExternalStore} from "react";
import {Alert,AppState,Pressable,ScrollView,Share,StyleSheet,Text,TextInput,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import MapView,{Marker,Polyline} from "react-native-maps";
import * as Location from "expo-location";
import {useLocalSearchParams} from "expo-router";
import {RoomClient} from "../../../../shared/convoy-client";
import {describe,invitation,nextInterval,statuses,vehicles,type Fix,type Session} from "../../../../shared/convoy";
import {origin,asFix,getSession,saveSession,startBackground,stopBackground,inBackground} from "../../convoy-location";

const coords=(f:Fix)=>({latitude:f.lat,longitude:f.lng});
const ask=(title:string,action:()=>void)=>Alert.alert(title,undefined,[{text:"Cancel",style:"cancel"},{text:"Confirm",onPress:action}]);
function remember(s?:Session){
  void saveSession(s).catch(()=>Alert.alert("Could not save your session on this device."));
  if(!s)void stopBackground().catch(()=>{});
}
function Button({text,press,on=false,disabled=false}:{text:string;press:()=>void;on?:boolean;disabled?:boolean}){
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={press}
    style={({pressed})=>[styles.button,on&&styles.on,(disabled||pressed)&&{opacity:.6}]}>
    <Text style={[styles.buttonText,on&&{color:"#052718"}]}>{text}</Text>
  </Pressable>;
}
function Field({label,value,set,limit=44}:{label:string;value:string;set:(s:string)=>void;limit?:number}){
  return <View style={{gap:6}}><Text style={styles.detail}>{label}</Text>
    <TextInput style={styles.field} accessibilityLabel={label} value={value} onChangeText={set}
      maxLength={limit} autoCapitalize={limit>90?"none":"words"} autoCorrect={false}/></View>;
}

export default function Convoy(){
  const {invite}=useLocalSearchParams<{invite?:string}>();
  const [client]=useState(()=>new RoomClient(origin,remember));
  const {board,session,busy,error,offline}=useSyncExternalStore(client.subscribe,client.snapshot,client.snapshot);
  const {send}=client;
  const [join,setJoin]=useState(!!invite);
  const [code,setCode]=useState(invite??"");
  const [title,setTitle]=useState("");
  const [destination,setDestination]=useState("");
  const [name,setName]=useState("");
  const [vehicle,setVehicle]=useState(invite?"Viewer":"Car");
  const [stop,setStop]=useState("");
  const [mode,setMode]=useState<"off"|"screen"|"background">("off");
  const [waiting,setWaiting]=useState(false);
  const [loading,setLoading]=useState(true);
  const watch=useRef<Location.LocationSubscription|null>(null);
  const map=useRef<MapView>(null);
  const me=board?.people.find(p=>p.id===session?.me);
  const owner=me?.role==="Lead";
  useEffect(()=>{
    let mounted=true;
    void getSession().then(async saved=>{
      if(!mounted || !saved)return;
      client.resume(saved);
      if(await inBackground(saved) && mounted)setMode("background");
    }).catch(()=>client.error("Could not restore the last session.")).finally(()=>{if(mounted)setLoading(false);});
    return ()=>{mounted=false;};
  },[client]);
  useEffect(()=>{
    if(!session)return;
    const refresh=()=>{if(AppState.currentState==="active")void send({action:"read"});};
    const timer=setInterval(refresh,5000);
    const sub=AppState.addEventListener("change",refresh);
    return ()=>{clearInterval(timer);sub.remove();watch.current?.remove();watch.current=null;};
  },[session,send]);
  const pins=(board?.people??[]).flatMap(p=>p.fix?[coords(p.fix)]:[]);
  if(board?.stop?.fix)pins.push(coords(board.stop.fix));
  const bounds=JSON.stringify(pins);
  const fit=()=>{
    if(pins.length===1)map.current?.animateToRegion({...pins[0],latitudeDelta:.018,longitudeDelta:.018},250);
    else if(pins.length)map.current?.fitToCoordinates(pins,{edgePadding:{top:52,right:40,bottom:40,left:40},animated:true});
  };
  useEffect(()=>{
    const points=JSON.parse(bounds);
    if(points.length===1)map.current?.animateToRegion({...points[0],latitudeDelta:.018,longitudeDelta:.018},250);
    else if(points.length)map.current?.fitToCoordinates(points,{edgePadding:{top:52,right:40,bottom:40,left:40},animated:true});
  },[bounds]);

  async function begin(background:boolean){
    if(!session)return;
    setWaiting(true);
    try{
      if(!(await Location.requestForegroundPermissionsAsync()).granted)return client.error("Allow location in settings to share.");
      if(background && !(await Location.requestBackgroundPermissionsAsync()).granted)return client.error("Background permission was declined. Try screen sharing.");
      const lease=(await send({action:"share"}))?.lease;
      if(!lease||client.snapshot().session!==session)return;
      if(background){
        await startBackground({session,lease});
        setMode("background");
        const p=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.Balanced});
        if(client.snapshot().session===session)void send({action:"fix",fix:asFix(p),lease});
      }else{
        let next=0;
        const location=await Location.watchPositionAsync({accuracy:Location.Accuracy.High,timeInterval:5000,distanceInterval:0},p=>{
          if(p.timestamp<next||client.snapshot().session!==session)return;
          const fix=asFix(p);next=fix.at+nextInterval(fix);
          void send({action:"fix",fix,lease});
        });
        if(session!==client.snapshot().session){location.remove();return;}
        watch.current=location;setMode("screen");
      }
    }catch{client.error("Could not get location. Background sharing requires an installed native build with location access.");}
    finally{setWaiting(false);}
  }
  async function pause(){
    watch.current?.remove();watch.current=null;
    try{if(mode==="background")await stopBackground();}
    catch{client.error("Check background location in system settings.");}
    setMode("off");
    if(!await send({action:"pause"}))client.error("Reconnect and clear your last position.");
  }
  function leave(){
    ask(owner?"End the convoy and delete everyone's positions?":"Leave and delete your position?",async()=>{
      if(await send({action:owner?"end":"leave"})){setMode("off");setCode("");setVehicle("Car");setJoin(false);setStop("");}
    });
  }
  const link=board?.invite?origin+"/convoy#"+board.invite:"";
  return <SafeAreaView edges={["top"]} style={styles.root}>
    <ScrollView contentContainerStyle={styles.contents} keyboardShouldPersistTaps="handled">
      <Text style={styles.kicker}>X1   /   CONVOY</Text>
      {!!error&&<Pressable onPress={()=>client.error("")}><Text style={styles.warning}>{error}</Text></Pressable>}
      {loading||(!board&&session)?<>
        <Text style={styles.detail}>{offline?"Reconnecting…":"Opening convoy…"}</Text>
        {offline&&<Button text="Forget this session" press={()=>client.reset()}/>}
      </>:!board||!me?<>

        <Text style={styles.title}>{join?"Join a convoy.":"Travel together."}</Text>
        <Text style={styles.detail}>One private map for your group. Sharing starts off. The room closes after eight hours by default.</Text>
        <View style={styles.row}>{[false,true].map(v=><Button key={String(v)} text={v?"Join with link":"Create convoy"} on={v===join}
          press={()=>{setJoin(v);setVehicle(v?"Viewer":"Car");client.error("");}}/>)}</View>
        {join?<Field label="Invitation link or code" value={code} set={setCode} limit={240}/>:<>
          <Field label="Trip name" value={title} set={setTitle}/>
          <Field label="Destination" value={destination} set={setDestination} limit={72}/>
        </>}
        <Field label="Your name" value={name} set={setName} limit={24}/>
        <Text style={styles.detail}>Travelling as</Text>
        <View style={styles.row}>{vehicles.filter(v=>join||v!=="Viewer").map(v=><Button key={v} text={v} on={v===vehicle} press={()=>setVehicle(v)}/>)}</View>
        <Button text={busy?"Connecting…":join?"Join convoy":"Create private convoy"} disabled={busy} on press={()=>{
          if(join&&!invitation(code))return client.error("Paste the complete invitation.");
          setMode("off");
          void send({action:join?"join":"create",name,title,destination,vehicle,invite:invitation(code)});
        }}/>
        <Text style={styles.detail}>Anyone with the link can join. Share it only with people you trust.</Text>
      </>:<>
        <Text style={styles.title}>{board.title}</Text>
        <Text style={styles.detail}>{board.destination} · {board.people.length}/20 members · Ends {new Date(board.expires).toLocaleTimeString()}</Text>
        {offline&&<Text style={styles.warning}>Reconnecting · Last known positions</Text>}
        {board.regroup&&<Text style={styles.warning}>The lead has requested a regroup</Text>}
        {board.stop&&<Text style={styles.warning}>Next stop · {board.stop.name}</Text>}
        {pins.length>0?<MapView ref={map} style={styles.map} userInterfaceStyle="dark" onMapReady={fit}
          initialRegion={{...pins[0],latitudeDelta:.04,longitudeDelta:.04}}>
          {board.people.flatMap(p=>p.fix?[<Marker key={p.id} coordinate={coords(p.fix)} title={p.name}
            description={describe(p,board)} pinColor={p.role==="Lead"?"#27cf85":"#548ee9"}/>]:[])}
          {board.people.flatMap(p=>p.fix && p.trail?.length?[<Polyline key={"trail"+p.id} coordinates={[...p.trail,p.fix].map(coords)} strokeColor="#29b778" strokeWidth={3}/>]:[])}
          {board.stop?.fix&&<Marker coordinate={coords(board.stop.fix)} title={board.stop.name} pinColor="#fdad4e"/>}
        </MapView>:<View style={styles.card}><Text style={styles.detail}>Waiting for a member to share their location.</Text></View>}
        {owner&&<Button text="Share invitation" on press={()=>void Share.share({message:link}).catch(()=>client.error("Unable to open sharing."))}/>}
        {me.role!=="Viewer"?<>
          {mode==="off"?<>
            <Text style={styles.detail}>Your GPS and recent trail will be visible to all room members. You can stop and clear them at any time.</Text>
            <Button text="Share while app is open" disabled={waiting||busy} press={()=>begin(false)}/>
            <Button text="Share in background" disabled={waiting||busy} press={()=>ask("Share GPS even when your screen locks until you stop or the room expires?",()=>void begin(true))}/>
            {me.fix&&<Button text="Clear last location" press={pause}/>}
          </>:<Button text={"Stop sharing · "+(mode==="screen"?"foreground":"background")} on press={pause} disabled={busy}/>}
          <View style={styles.row}>{statuses.map(status=><Button key={status} text={status} on={(me.status??"Ready")===status} press={()=>void send({action:"status",status})}/>)}</View>
        </>:<Text style={styles.detail}>Viewer mode · Location stays private</Text>}
        <Text style={styles.heading}>Travelling together</Text>
        {board.people.map(p=><View key={p.id} style={styles.card}>
          <Text style={styles.heading}>{p.name}{p.id===me.id?" (you)":""} · {p.role}</Text>
          <Text style={styles.detail}>{p.vehicle} · {describe(p,board)}{p.status?" · "+p.status:""}</Text>
          {owner && p.id!==me.id&&<View style={styles.row}>
            {p.role!=="Viewer"&&<Button text={p.role==="Sweeper"?"Clear sweeper":"Make sweeper"} press={()=>void send({action:"sweeper",target:p.id})}/>}
            <Button text="Remove" press={()=>ask("Remove and replace the link?",()=>void send({action:"remove",target:p.id}))}/>
          </View>}
        </View>)}
        {owner&&<>
          <Button text={board.regroup?"Cancel regroup":"Ask everyone to regroup"} press={()=>void send({action:"regroup"})}/>
          <Field label="Meeting point" value={stop} set={setStop} limit={60}/>
          <Button text="Set next stop" disabled={!stop.trim()} press={()=>void send({action:"stop",name:stop})}/>
          {me.fix&&<Button text="Pin stop at my location" disabled={!stop.trim()} press={()=>void send({action:"stop",name:stop,pin:true})}/>}
          {board.stop&&<Button text="Clear stop" press={()=>void send({action:"stop"})}/>}
          <Button text="Replace invitation" press={()=>ask("Disable the previous link?",()=>void send({action:"rotate"}))}/>
        </>}
        <Button text={owner?"End convoy":"Leave convoy"} disabled={busy} press={leave}/>
      </>}
    </ScrollView>
  </SafeAreaView>;
}
const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:"#0c100f"},contents:{gap:14,padding:20,paddingBottom:48},
  kicker:{fontSize:12,fontWeight:"700",letterSpacing:2,color:"#60efac"},
  title:{fontSize:34,fontWeight:"700",letterSpacing:-1.3,color:"white"},
  detail:{fontSize:14,color:"#b7c6be",lineHeight:21},heading:{fontSize:17,fontWeight:"600",color:"white"},
  warning:{padding:12,backgroundColor:"#382c1b",borderRadius:12,color:"#ffcd85"},
  row:{flexDirection:"row",gap:8,flexWrap:"wrap"},
  button:{backgroundColor:"#1d2823",minHeight:46,borderRadius:12,justifyContent:"center",alignItems:"center",paddingHorizontal:14,paddingVertical:10,flexGrow:1},
  buttonText:{color:"#f4f6f5",fontSize:15,fontWeight:"600"},on:{backgroundColor:"#60efac"},
  field:{backgroundColor:"#17211c",borderColor:"#354039",borderWidth:1,borderRadius:12,padding:12,color:"white",fontSize:16},
  map:{height:260,borderRadius:16},card:{padding:14,borderRadius:14,gap:7,backgroundColor:"#151e19"}
});
