// BNA UI progress, adapted for a read-only journey timeline.
import { useEffect } from "react";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useColor } from "@/hooks/useColor";
import { View } from "./view";

export function Progress({value, height=6}:{value:number;height?:number}) {
  const fill=useColor("primary");
  const track=useColor("muted");
  const percent=Math.min(100,Math.max(0,value));
  const width=useSharedValue(percent);
  useEffect(()=>{width.set(withTiming(percent,{duration:500}));},[width,percent]);
  const style=useAnimatedStyle(()=>({width:(width.get()+"%") as `${number}%`}));
  return <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.round(percent)}} style={{height,backgroundColor:track,borderRadius:height,overflow:"hidden"}}>
    <Animated.View style={[{height,backgroundColor:fill,borderRadius:height},style]}/>
  </View>;
}
