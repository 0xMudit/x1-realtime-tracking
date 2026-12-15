import {setup,sql,redis,kafka,topic,group,project} from "./core.mjs";
export async function startWorker(){
  await setup();
  const cache=redis();
  await cache.connect();
  const worker=kafka.consumer({groupId:group});
  await worker.connect();
  await worker.subscribe({topic,fromBeginning:true});
  let running=true;
  await worker.run({eachBatchAutoResolve:false,eachBatch:async({batch,resolveOffset,heartbeat,isRunning,isStale})=>{
    for(let i=0;i<batch.messages.length && running && isRunning() && !isStale();i+=500){
      const chunk=batch.messages.slice(i,i+500);
      const events=chunk.flatMap(m=>{
        try{const e=JSON.parse(m.value);return e.trip===m.key.toString()?[e]:[];}
        catch{return [];}
      });
      while(running && isRunning() && !isStale()){
        try{await project(cache,events);break;}
        catch(error){
          console.warn("Projection paused",error.code||error.name);
          await new Promise(resolve=>setTimeout(resolve,1000));
          await heartbeat();
        }
      }
      if(!running || !isRunning() || isStale())return;
      resolveOffset(chunk.at(-1).offset);
      await heartbeat();
    }
  }});
  return async()=>{running=false;await worker.disconnect();cache.destroy();};
}
if(import.meta.main || process.argv[1]?.endsWith("worker.mjs")){
  const stop=await startWorker();
  console.log("Worker subscribed");
  const close=async()=>{await stop();await sql.end();};
  process.once("SIGINT",close);
  process.once("SIGTERM",close);
}
