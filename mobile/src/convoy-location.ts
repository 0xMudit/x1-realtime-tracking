import * as Location from "expo-location";
import * as SecureStore from "expo-secure-store";
import * as Tasks from "expo-task-manager";
import {convoy,ConvoyError,nextInterval,type Session,type Fix} from "../../shared/convoy";

export const origin=(process.env.EXPO_PUBLIC_X1_WEB_URL || "https://x1-kashmir.vercel.app").replace(/\/+$/,"");
const task="x1-convoy-live";
const activeKey="x1.convoy.background";
const sessionKey="x1.convoy.session";
const options={keychainAccessible:SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY};
type Active={session:Session;lease:string};
export async function getSession():Promise<Session|undefined>{
  return JSON.parse(await SecureStore.getItemAsync(sessionKey)??"null")??undefined;
}
export async function saveSession(s?:Session){
  if(s)await SecureStore.setItemAsync(sessionKey,JSON.stringify(s),options);
  else await SecureStore.deleteItemAsync(sessionKey);
}
export function asFix(p:Location.LocationObject):Fix{
  return {lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy??5000,
    speed:p.coords.speed??undefined,at:Math.round(p.timestamp)};
}
export async function stopBackground(){
  await SecureStore.deleteItemAsync(activeKey);
  if(await Location.hasStartedLocationUpdatesAsync(task))await Location.stopLocationUpdatesAsync(task);
}
export async function inBackground(s:Session){
  const active:Active|null=JSON.parse(await SecureStore.getItemAsync(activeKey)??"null");
  return active?.session.me===s.me && await Location.hasStartedLocationUpdatesAsync(task);
}
let next=0;
Tasks.defineTask<{locations:Location.LocationObject[]}>(task,async({data,error})=>{
  if(error || !data)return;
  const active:Active|null=JSON.parse(await SecureStore.getItemAsync(activeKey)??"null");
  if(!active || Date.now()>=active.session.expires){await stopBackground();return;}
  const point=data.locations.at(-1);
  if(!point || point.timestamp<next)return;
  const fix=asFix(point);
  next=fix.at+nextInterval(fix);
  try{
    await convoy(origin,{action:"fix",fix,lease:active.lease},active.session);
  }catch(e){
    if(e instanceof ConvoyError && [403,409,410].includes(e.code))await stopBackground();
    // Drop failed points. A fresh position supersedes them on reconnect.
  }
});
export async function startBackground(active:Active){
  next=0;
  await SecureStore.setItemAsync(activeKey,JSON.stringify(active),options);
  try{
    await Location.startLocationUpdatesAsync(task,{
      accuracy:Location.Accuracy.High,timeInterval:5000,distanceInterval:10,
      activityType:Location.ActivityType.AutomotiveNavigation,showsBackgroundLocationIndicator:true,
      foregroundService:{notificationTitle:"X1 Convoy",notificationBody:"Sharing your location. Open Convoy to stop.",killServiceOnDestroy:true}
    });
  }catch(e){await SecureStore.deleteItemAsync(activeKey);throw e;}
}
