import type { PropsWithChildren } from "react";
import { router } from "expo-router";
import { ScrollView, StyleSheet } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors } from "../src/theme";
import { Text } from "./ui/text";
import { Button } from "./ui/button";

export function MorePage({ title, subtitle, children, root }: PropsWithChildren<{ title: string; subtitle: string; root?: boolean }>) {
  return <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {!root && <Button label="Back to More" icon={ChevronLeft} variant="secondary" size="icon" onPress={()=>router.dismissTo("/more")}/>}
      <Text style={styles.kicker}>X1 KASHMIR</Text>
      <Text variant="title" style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
      {children}
    </ScrollView>
  </SafeAreaView>;
}
const styles=StyleSheet.create({
  safe:{flex:1,backgroundColor:colors.background},
  content:{padding:18,paddingBottom:36},
  kicker:{marginTop:16,color:colors.green,fontSize:11,fontWeight:"800",letterSpacing:1.5},
  title:{marginTop:7,color:colors.text,fontSize:28,fontWeight:"700",letterSpacing:-.7},
  subtitle:{marginTop:6,color:colors.muted,fontSize:14,lineHeight:21},
});
