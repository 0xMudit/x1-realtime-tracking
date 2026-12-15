import assert from "node:assert/strict";
import {latLngToCell} from "h3-js";
const base=process.argv[2]??"http://localhost:3000";
// A synthetic test location, separate from the default demo pickup.
const cell=latLngToCell(28.6721,77.192,8);
const url=base+"/api/city/world?cell="+cell;
async function read(layout="",scenario){
  const response=await fetch(url+"&layout="+layout+(scenario?"&scenario="+scenario:""),
    scenario?{method:"POST",headers:{"Content-Type":"application/json"}}:{});
  assert.equal(response.status,200);
  const result=await response.json();
  result.state=JSON.parse(result.state);
  assert.equal(result.state.drivers.length,100);
  return result;
}
const first=await read();
assert.equal(first.layout.cars.length,100);
const mode=first.state.selected==="rain"?"day":"rain";
try{
  const update=await read(first.layoutId,mode);
  assert.equal(update.layout,undefined);
  const second=await read();
  assert.equal(second.state.selected,mode);
  assert.equal(first.layoutId,second.layoutId);
  assert.equal(second.state.drivers.length,100);
  if(second.version===update.version)assert.deepEqual(second.state,update.state);
  assert.deepEqual(second.layout,first.layout);
  console.log("PASS common roads, 100 vehicles, shared scenario and independent late join",second.version);
}finally{await read(first.layoutId,first.state.selected);}
