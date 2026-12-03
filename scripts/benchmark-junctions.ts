import { mkdir,writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { createJunctionLoad } from '../src/traffic-load';

const results=[];
for(const count of [1000,5000,10000]){
  const sim=createJunctionLoad(count);for(let i=0;i<60;i++)sim.step();
  const samples:number[]=[],queries:number[]=[],misses:number[]=[];let occupied=0,peak=0,crossings=0;
  for(let tick=0;tick<240;tick++){
    const before=sim.vehicles.map(v=>v.leg??0),start=performance.now();sim.step();samples.push(performance.now()-start);
    queries.push(sim.engine.metrics.junctionPairs);misses.push(sim.engine.metrics.junctionCacheMisses);
    occupied+=sim.engine.metrics.junctionOccupants;peak=Math.max(peak,sim.engine.metrics.junctionOccupants);
    for(let i=0;i<sim.vehicles.length;i++)if((sim.vehicles[i].leg??0)>before[i]&&sim.engine.network.lanes[sim.vehicles[i].trip!.legs[before[i]].lane].type==='junction')crossings++;
  }
  samples.sort((a,b)=>a-b);
  const result={vehicles:count,junctions:Math.ceil(count/20),p50Ms:+samples[120].toFixed(3),p95Ms:+samples[228].toFixed(3),maxMs:+samples.at(-1)!.toFixed(3),crossingsIn8s:crossings,averageOnJunctions:Math.round(occupied/240),peakOnJunctions:peak,pairQueriesPerStep:Math.round(queries.reduce((a,b)=>a+b)/240),geometryMissesIn8s:misses.reduce((a,b)=>a+b),profiles:sim.engine.junctionReservations.profileCount,pairs:sim.engine.junctionReservations.pairCount};
  results.push(result);console.log(result);
}
// Compare only the admission rule with the old full-corridor reference policy.
const comparison=[];
for(const policy of ['corridor-reference','body-time-windows']){
  const sim=createJunctionLoad(20);
  if(policy==='corridor-reference')sim.engine.junctionReservations.conflicts=(_a,ca,_b,cb)=>!!sim.engine.network.conflicts(ca.id,cb.id);
  for(const v of sim.vehicles){const legs=v.trip!.legs.slice(0,3);v.trip={...v.trip!,legs,distance:legs.reduce((n,l)=>n+l.end-l.start,0)};}
  let crossings=0,clearedBy10s=0,peak=0;
  for(let tick=0;tick<60*30&&sim.vehicles.length;tick++){
    const before=new Map(sim.vehicles.map(v=>[v.id,v.leg??0]));sim.step();peak=Math.max(peak,sim.engine.metrics.junctionOccupants);
    for(const v of sim.vehicles){const previous=before.get(v.id)!;if((v.leg??0)>previous&&sim.engine.network.lanes[v.trip!.legs[previous].lane].type==='junction')crossings++;}
    if(tick===299)clearedBy10s=crossings;
  }
  comparison.push({policy,scenario:'one crossing per trip; 20 mixed vehicles on four approaches; no respawn',clearedBy10s,completedBy60s:sim.completed,elapsedSeconds:+sim.time.toFixed(2),peakSimultaneous:peak});
}
console.log({comparison});
await mkdir('test-results',{recursive:true});await writeFile('test-results/junction-benchmark.json',JSON.stringify({date:new Date().toISOString(),cpu:cpus()[0]?.model,runtime:process.version,stepHz:30,scenario:'20 mixed vehicles per four-way junction, 2 s warm-up + 8 s measured',results,comparison},null,2)+'\n');
