/// <reference lib="webworker" />
import { Simulation, World, type Vehicle } from './simulation';
import { NUMERIC_FIELDS, STRIDE, TRAFFIC_STATES } from './traffic-protocol';

let sim:Simulation|undefined,epoch=0;
let known=new Set<number>();
self.onmessage=(event:MessageEvent)=>{
  const m=event.data;
  if(m.type==='init'){
    epoch=m.epoch;const world=new World();world.restore(m.world);
    sim=new Simulation(world);sim.restore(m.snapshot);known=new Set();
    self.postMessage({type:'ready',epoch});return;
  }
  if(m.type!=='step'||m.epoch!==epoch||!sim)return;
  sim.paused=false;sim.target=m.target;sim.types=m.types;
  for(let i=0;i<m.steps;i++)sim.step();
  const bytes=sim.vehicles.length*STRIDE*8;
  const buffer=m.buffer?.byteLength>=bytes?m.buffer:new ArrayBuffer(bytes);
  const data=new Float64Array(buffer),born:Pick<Vehicle,'id'|'kind'|'trip'|'inGarage'>[]=[];
  const alive=new Set<number>();
  for(let i=0;i<sim.vehicles.length;i++){
    const v=sim.vehicles[i],o=i*STRIDE;alive.add(v.id);
    if(!known.has(v.id))born.push({id:v.id,kind:v.kind,trip:v.trip,inGarage:v.inGarage});
    data[o]=v.id;data[o+1]=v.pose.x;data[o+2]=v.pose.y;data[o+3]=v.pose.z;data[o+4]=v.pose.angle;
    data[o+5]=TRAFFIC_STATES.indexOf(v.state??'driving');data[o+6]=v.braking?1:0;data[o+7]=v.inGarage?1:0;
    for(let j=0;j<NUMERIC_FIELDS.length;j++)data[o+8+j]=v[NUMERIC_FIELDS[j]]??NaN;
  }
  known=alive;
  self.postMessage({type:'frame',epoch,buffer,count:sim.vehicles.length,born,awareness:sim.vehicles.map(v=>v.aiAwareness),time:sim.time,completed:sim.completed,nextId:sim.nextId,seed:sim.seed,spawnCredit:sim.spawnCredit,metrics:sim.engine.metrics},[buffer]);
};
