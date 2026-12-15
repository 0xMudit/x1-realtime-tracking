import {distanceKm} from "@/shared/geo-client";
import type {Snapshot} from "@/shared/journey";

export function DispatchInspector({trip,open,toggle}:{trip:Snapshot;open:boolean;toggle:(value:boolean)=>void}){
  const candidates=trip.comparison??[];
  if(!candidates.length)return null;
  const selected=trip.candidate;
  const winner=candidates.findIndex(c=>c.id===selected.id);
  const air=(c:typeof selected)=>distanceKm(c.position,trip.pickup.point);
  return <details className="x1-options" open={open} onToggle={e=>toggle(e.currentTarget.open)}>
    <summary>Why this driver? · {candidates.length} compared</summary>
    <p>{trip.requestedVehicle?"You requested this driver directly.":candidates.length===1?
      "Only one eligible driver was available for this request.":winner>0?
      "A previous offer ended. The next driver took over.":"Lowest road ETA wins. Road distance and driver ID break ties."}</p>
    <table><thead><tr><th>Driver</th><th>Air km</th><th>ETA</th><th>Stars</th></tr></thead>
    <tbody>{candidates.map((c,i)=>{
      const chosen=c.id===selected.id;
      const reason=chosen?"Selected":i<winner?"Offer ended":
        c.approach.duration===selected.approach.duration?c.approach.distance===selected.approach.distance?"ID tie-break":"Longer road distance":air(c)<air(selected)?"Closer, slower by road":"Longer pickup";
      return <tr key={c.id} className={chosen?"winner":""}><td>{c.id}<small>{reason}</small></td>
        <td>{air(c).toFixed(2)}</td><td>{Math.ceil(c.approach.duration)}s</td>
        <td>{(4.4+(Number(c.id.split("-")[1])*7%6)/10).toFixed(1)}</td></tr>;
    })}</tbody></table>
    <p>Road ETAs before demo timing. Ratings are illustrative. Green marks the selected approach.{candidates.length>1?" Blue routes show alternatives.":""}</p>
  </details>;
}
