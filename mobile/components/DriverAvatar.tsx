import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import type { Driver } from "../src/ride-context";
export function DriverAvatar({driver,size=48}:{driver:Driver;size?:number}) {
  return <Avatar size={size} key={driver.plate}>
    {!!driver.photo && <AvatarImage source={{uri:driver.photo}}/>}
    <AvatarFallback style={{position:"absolute",backgroundColor:"#214033"}} textStyle={{color:"#9ff9ce",fontWeight:"700"}}>
    {driver.name.split(/\s+/).slice(0,2).map(word=>word[0]).join("").toUpperCase()}
  </AvatarFallback></Avatar>;
}
