import {distanceKm} from "@/shared/geo-client";
import {bookedTravelMs,type Snapshot} from "@/shared/journey";

export function DispatchInspector({trip,open,toggle}:{trip:Snapshot;open:boolean;toggle:(value:boolean)=>void}){
  const candidates=trip.comparison??[];
  const selected=trip.candidate;
  const air=(c:typeof selected)=>distanceKm(c.position,trip.pickup.point);
  return <details className="x1-options" open={open} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary>Why this driver? · {candidates.length} compared</summary>
    <p>{trip.requestedVehicle?"You requested this driver directly.":selected.id!==candidates[0].id?
      "A previous offer ended. The next driver took over.":"Lowest road ETA wins. Road distance and driver ID break ties."}</p>
    <table><thead><tr><th>Driver</th><th>Air km</th><th>ETA</th><th>Stars</th></tr></thead>
    <tbody>{candidates.map((c,i)=>{
      const chosen=c.id===selected.id;
      const reason=chosen?"Selected":i<candidates.findIndex(d=>d.id===selected.id)?"Offer ended":
        c.approach.duration===selected.approach.duration?"ETA tie":air(c)<air(selected)?"Closer, slower by road":"Longer pickup";
      return <tr key={c.id} className={chosen?"winner":""}><td>{c.id}<small>{reason}</small></td>
        <td>{air(c).toFixed(2)}</td><td>{Math.ceil(bookedTravelMs(c.approach)/1000)}s</td>
        <td>{(4.4+(Number(c.id.split("-")[1])*7%6)/10).toFixed(1)}</td></tr>;
    })}</tbody></table>
    <p>Pickup times at 4×. Ratings are illustrative. Green marks the selected approach. Blue routes show alternatives.</p>
  </details>;
}
