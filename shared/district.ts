import {latLngToCell,cellToLatLng} from "h3-js";
import type {Point} from "./geo-client";

export const district=(point:Point)=>latLngToCell(...point,8);
export const anchor=(point:Point):Point=>cellToLatLng(district(point));
export const cityAge=(time:number)=>145+Math.floor(time/1000)%1800;
