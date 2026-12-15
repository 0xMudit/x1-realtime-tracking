import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import Ionicons from "@expo/vector-icons/Ionicons";
import { webOrigin } from "../../../../web-origin";
import { colors } from "../../../../theme";

const pages = {
  tour: ["Guided tour", "/engineering/tour"], engineering: ["Engineering", "/engineering"],
  live: ["Live tracking", "/#live"], rush: ["Rush Hour", "/#rush"],
  capacity: ["Capacity lab", "/#capacity"], architecture: ["Architecture", "/#architecture"],
  research: ["Industry notes", "/#research"], ride: ["Ride demo", "/"],
} as const;

export default function Workspace() {
  const { page } = useLocalSearchParams<{page: string}>();
  const [title, path] = Object.hasOwn(pages, page) ? pages[page as keyof typeof pages] : pages.live;
  const uri = webOrigin + path;
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  return <SafeAreaView edges={["top","left","right"]} style={s.root}>
    <View style={s.bar}>
      <Pressable accessibilityLabel="Back to More" onPress={() => router.dismissTo("/more")} style={s.action}>
        <Ionicons name="chevron-back" size={24} color={colors.text} />
      </Pressable>
      <Text style={s.title}>{title}</Text>
      {loading && !failed && <ActivityIndicator color={colors.green} />}
      <Pressable accessibilityLabel="Open website in browser" onPress={() => void Linking.openURL(uri)} style={s.action}>
        <Ionicons name="open-outline" size={20} color={colors.text} />
      </Pressable>
    </View>
    {failed ? <View style={s.error}>
      <Text style={s.title}>Couldn’t load {title}</Text>
      <Pressable onPress={() => {setFailed(false);setLoading(true);}} style={s.action}><Text style={{color:colors.green}}>Try again</Text></Pressable>
    </View> : <WebView source={{uri}} style={s.root} onLoadEnd={() => setLoading(false)}
      onError={() => setFailed(true)} onHttpError={event => { if(event.nativeEvent.url.split("#")[0] === uri.split("#")[0]) setFailed(true); }}
      onShouldStartLoadWithRequest={({url}) => {
        if (url.startsWith(webOrigin + "/") || url === "about:blank") return true;
        if (url.startsWith("https://")) void Linking.openURL(url);
        return false;
      }} />}
  </SafeAreaView>;
}
const s = StyleSheet.create({
  root:{flex:1, backgroundColor:colors.background},
  bar:{flexDirection:"row",alignItems:"center",paddingHorizontal:6, gap:8},
  action:{minHeight:48,minWidth:44, alignItems:"center",justifyContent:"center"},
  title:{color:colors.text,fontSize:16,fontWeight:"600", flexShrink:1, marginRight:"auto"},
  error:{padding:24,gap:16},
});
