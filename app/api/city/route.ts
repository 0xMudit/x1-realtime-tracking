import {isValidCell,getResolution} from "h3-js";
import {cityFeed,sharedCityHealth} from "@/lib/city-feed";
import {streamMetrics} from "@/lib/stream-bridge";
import {occupancy} from "@/lib/inventory";

export async function GET(request:Request){
  const params=new URL(request.url).searchParams;
  if(params.has("metrics")){
    const [health,pipeline]=await Promise.all([sharedCityHealth(),streamMetrics()]);
    return Response.json({...health,pipeline},{headers:{"Cache-Control":"no-store"}});
  }
  const cell=params.get("cell")??"";
  if(!isValidCell(cell)||getResolution(cell)!==8)return Response.json({}, {status:400});
  if(params.get("stream")==="1")return cityFeed(cell,request.signal);
  return Response.json({held:await occupancy(cell),time:Date.now()},{headers:{"Cache-Control":"no-store"}});
}
