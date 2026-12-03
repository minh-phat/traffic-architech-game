import { mkdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { createTrafficLoad } from '../src/traffic-load';

const results=[];
for(const count of [1000,2000,5000,10000]){
  const sim=createTrafficLoad(count);
  for(let i=0;i<60;i++)sim.step();
  const samples:number[]=[],checks:number[]=[];
  for(let i=0;i<240;i++){const start=performance.now();sim.step();samples.push(performance.now()-start);checks.push(sim.engine.metrics.bodyChecks);}
  samples.sort((a,b)=>a-b);
  const result={vehicles:sim.vehicles.length,p50Ms:+samples[Math.floor(samples.length*.5)].toFixed(3),p95Ms:+samples[Math.floor(samples.length*.95)].toFixed(3),maxMs:+samples.at(-1)!.toFixed(3),bodyChecksPerStep:Math.round(checks.reduce((a,b)=>a+b,0)/checks.length),moving:sim.vehicles.filter(v=>v.speed>.5).length};
  results.push(result);console.log(result);
  if(sim.vehicles.length!==count)throw Error('The benchmark lost vehicles.');
}
await mkdir('test-results',{recursive:true});
await writeFile('test-results/traffic-benchmark.json',JSON.stringify({date:new Date().toISOString(),runtime:process.version,cpu:cpus()[0]?.model,stepHz:30,network:'100 separated one-way corridors, 150 km total, mixed fleet; no junctions',results},null,2)+'\n');
