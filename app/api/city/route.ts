import {isValidCell,getResolution} from "h3-js";
import {occupancy} from "@/lib/inventory";

export async function GET(request:Request){
  const cell=new URL(request.url).searchParams.get("cell")??"";
  if(!isValidCell(cell)||getResolution(cell)!==8)return Response.json({}, {status:400});
  return Response.json({held:await occupancy(cell),time:Date.now()},{headers:{"Cache-Control":"no-store"}});
}
