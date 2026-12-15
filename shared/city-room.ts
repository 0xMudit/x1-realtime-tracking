import type {RoutedVehicle} from "../components/demo-fleet";
import type {RoadPath} from "./geo-client";

export type Layout={roads:RoadPath[];cars:(Omit<RoutedVehicle,"road">&{index:number})[]};
export function packFleet(fleet:RoutedVehicle[]):Layout{
  const ordered=fleet.slice().sort((a,b)=>a.id.localeCompare(b.id));
  const roads=[...new Set(ordered.map(c=>c.road))];
  return {roads,cars:ordered.map(({road,...car})=>({...car,index:roads.indexOf(road)}))};
}
export function unpackFleet(layout:Layout):RoutedVehicle[]{
  return layout.cars.map(({index,...car})=>({...car,road:layout.roads[index]}));
}
export type SharedFrame={layoutId:string;state:string;at:number;version:number};
