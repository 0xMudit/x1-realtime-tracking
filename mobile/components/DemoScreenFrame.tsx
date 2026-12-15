import { useState, type PropsWithChildren, type ReactNode } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useIsFocused } from "expo-router";
import { ChevronDown, ChevronUp, Layers, LocateFixed } from "lucide-react-native";
import { View } from "./ui/view";
import { Text } from "./ui/text";
import { Button } from "./ui/button";
import { BottomSheet, useBottomSheet } from "./ui/bottom-sheet";
import { FleetMap } from "./FleetMap";
import { MapSettings } from "./MapSettings";
import { useRide } from "../src/ride-context";
import { usePreferences } from "../src/preferences";
import { colors } from "../src/theme";

type Props = PropsWithChildren<{section:string; title:string; summary:string; expanded:boolean; toggle:()=>void; preview?:ReactNode}>;
const snapPoints=[.68,.9];
export function DemoScreenFrame({children,section,title,summary,expanded,toggle,preview}:Props) {
  const ride = useRide();
  const {prefs} = usePreferences();
  const [sheetHeight,setSheetHeight] = useState(0);
  const layers = useBottomSheet();
  const [centerKey,recenter] = useState(0);
  const focused = useIsFocused();
  const {height} = useWindowDimensions();
  return <View style={styles.root}>
    {focused && <FleetMap centerKey={centerKey} sheetHeight={sheetHeight} ride={ride} prefs={prefs}/>}
    <SafeAreaView pointerEvents="box-none" style={{flex:1}} edges={["top","left","right"]}>
      <View pointerEvents="box-none" style={styles.header}>
        <View pointerEvents="none" style={styles.brand}>
          <View style={styles.logo}><Text style={styles.x}>X</Text></View>
          <View><Text style={ui.bold}>X1 Kashmir</Text><Text style={styles.caption}>{section} · Demo</Text></View>
        </View>
        <View style={{gap:8}}>
          <Button size="icon" variant="secondary" icon={Layers} label="Map settings" onPress={layers.open} />
          <Button size="icon" variant="secondary" icon={LocateFixed} label="Recenter map" onPress={()=>recenter(k=>k+1)} />
        </View>
      </View>
      <View pointerEvents="box-none" style={styles.content}>
        {!!process.env.EXPO_PUBLIC_CARTO_BASEMAP_KEY?.trim() && <Text pointerEvents="none" style={styles.credit}>© OpenStreetMap contributors · © CARTO</Text>}
        <View onLayout={e=>setSheetHeight(Math.round(e.nativeEvent.layout.height))}
          style={[styles.sheet,{maxHeight:height<520?"83%":"72%"}]}>
          {!expanded && preview ? preview : <Pressable accessibilityRole="button" accessibilityState={{expanded}} accessibilityLabel={expanded?"Collapse panel":"Expand panel"} onPress={()=>{Keyboard.dismiss();toggle();}} style={styles.toggle}>
            <View style={styles.handle}/>
            <View style={ui.row}>
              <View style={{flex:1,gap:4}}>
                <Text style={ui.title} numberOfLines={1}>{title}</Text>
                {(!expanded || !ride.trip || section==="Fleet") && <Text style={ui.muted} numberOfLines={2}>{summary}</Text>}
              </View>
              <View style={styles.disclosure}>{expanded?<ChevronDown size={21} color="white"/>:<ChevronUp size={21} color="white"/>}</View>
            </View>
          </Pressable>}
          {expanded && <ScrollView key={ride.stage} style={{flexShrink:1}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} contentContainerStyle={styles.inner}>{children}</ScrollView>}
        </View>
      </View>
    </SafeAreaView>
    <BottomSheet title="Map settings" isVisible={layers.isVisible} onClose={layers.close} snapPoints={snapPoints}>
      <MapSettings/>
      <Button onPress={layers.close}>Done</Button>
    </BottomSheet>
  </View>;
}
export const ui=StyleSheet.create({
  row:{flexDirection:"row",alignItems:"center",gap:12},
  title:{fontSize:22,fontWeight:"700",letterSpacing:-.65,color:colors.text},
  bold:{fontSize:16,fontWeight:"600",color:colors.text},
  muted:{fontSize:13,lineHeight:19,color:"#acb6b1"},
  section:{fontSize:12,fontWeight:"700",color:"#a2afa8",letterSpacing:.6},
  card:{padding:15,gap:12,backgroundColor:"#1c211f",borderWidth:1,borderColor:"#2e3632",borderRadius:16},
});
const styles=StyleSheet.create({
  root:{flex:1,backgroundColor:colors.background},
  header:{zIndex:2,flexDirection:"row",justifyContent:"space-between",alignItems:"flex-start",marginHorizontal:16,marginTop:12},
  brand:{flexDirection:"row",alignItems:"center",gap:10,borderRadius:18,padding:10,paddingRight:17,backgroundColor:"#101412f7",borderColor:"#ffffff20",borderWidth:1},
  logo:{height:36,width:36,borderRadius:12,backgroundColor:colors.green,justifyContent:"center",alignItems:"center"},
  x:{fontSize:22,fontWeight:"900",color:"#05170e"},
  caption:{fontSize:11,marginTop:2,color:"#a4afa9"},
  content:{flex:1,justifyContent:"flex-end"},
  credit:{alignSelf:"flex-start",fontSize:10,color:"#eee",paddingVertical:4,paddingHorizontal:8,backgroundColor:"#090b0add",borderRadius:6,margin:8},
  sheet:{backgroundColor:"#101412",borderTopLeftRadius:26,borderTopRightRadius:26,borderWidth:1,borderColor:"#ffffff1c",borderBottomWidth:0},
  handle:{alignSelf:"center",width:38,height:4,borderRadius:3,backgroundColor:"#515b56",marginBottom:15},
  toggle:{paddingHorizontal:20,paddingTop:10,paddingBottom:18},
  disclosure:{width:42,height:42,backgroundColor:"#262d29",alignItems:"center",justifyContent:"center",borderRadius:21},
  inner:{paddingHorizontal:18,paddingBottom:20,gap:14},
});
