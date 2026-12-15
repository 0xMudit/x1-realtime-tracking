import {distanceKm,offset,pointAlong,type Point,type RoadPath} from "./geo-client";

export type PoolMatch={name:string;board:number;exit:number;walkMetres:number};
type Request={name:string;from:Point;to:Point};

// Use virtual curb stops on the existing route. This avoids new routing calls
// and guarantees zero added driving distance for the original passenger.
export function matchPool(road:RoadPath,requests:Request[]):PoolMatch|undefined {
  const stops=Array.from({length:19},(_,i)=>pointAlong(road.points,(i+1)/20));
  let best:PoolMatch|undefined;
  let high=-Infinity;
  for(const rider of requests){
    const walkIn=stops.map(p=>distanceKm(p,rider.from)*1000);
    const walkOut=stops.map(p=>distanceKm(p,rider.to)*1000);
    for(let i=0;i<stops.length;i++){
      if(walkIn[i]>200)continue;
      for(let j=i+4;j<stops.length;j++){
        if(walkOut[j]>200)continue;
        const walk=walkIn[i]+walkOut[j];
        const score=(j-i)*road.distance/20-4*walk;
        if(score<=high)continue;
        high=score;
        best={name:rider.name,board:(i+1)/20,exit:(j+1)/20,walkMetres:Math.round(walk)};
      }
    }
  }
  return best;
}

export function demoPool(road:RoadPath){
  // Seed repeatable rider requests around this particular road, including a
  // guaranteed on-route option even on a very short trip.
  const seed=Math.round(road.distance);
  const requests=["Meera","Samar","Zoya","Aarav","Riya"].map((name,i)=>{
    const start=(2+(seed+i*3)%7)/20;
    const end=(12+(seed+i*5)%7)/20;
    const walk=i===0?0:((seed+i*13)%100)/1000;
    return {name,from:offset(pointAlong(road.points,start),walk,i),
      to:offset(pointAlong(road.points,end),walk,i+1)};
  });
  return matchPool(road,requests);
}

// A detour replaces only the remaining geometry. Preserve the original
// boarding and alighting times, including stops that have already passed.
export function remainingPool(pool:PoolMatch,progress:number):PoolMatch{
  const remaining=(stop:number)=>stop<=progress?0:(stop-progress)/(1-progress);
  return {...pool,board:remaining(pool.board),exit:remaining(pool.exit)};
}
