import { Simulation, type Vehicle } from './simulation';
import { NUMERIC_FIELDS, STRIDE, TRAFFIC_STATES } from './traffic-protocol';
import type { Trip } from './traffic-network';

type Snapshot=ReturnType<Simulation['snapshot']>;
type Packed={header:Omit<Snapshot,'vehicles'>;data:Float64Array;kinds:Vehicle['kind'][];trips:(Trip|undefined)[];awareness:(number[]|undefined)[]};
type Frame={time:number;count:number;full?:Snapshot;packed?:Packed};
/** Bounded both by time and vehicle states. Large fleets use packed numeric
 * checkpoints instead of 10,000 structuredClone calls on a render frame. */
export class Timeline {
  private frames:Frame[]=[];private cursor=0;private states=0;
  constructor(private sim:Simulation){this.reset();}
  get start(){return this.frames[0].time;}
  get end(){return this.frames.at(-1)!.time;}
  private capture():Frame{
    const sim=this.sim,n=sim.vehicles.length;
    if(n<=500)return {time:sim.time,count:n,full:sim.snapshot()};
    const data=new Float64Array(n*STRIDE),kinds:Vehicle['kind'][]=[],trips:(Trip|undefined)[]=[],awareness:(number[]|undefined)[]=[];
    for(let i=0;i<n;i++){
      const v=sim.vehicles[i],o=i*STRIDE;kinds.push(v.kind);trips.push(v.trip);awareness.push(v.aiAwareness?.slice());
      data[o]=v.id;data[o+1]=v.pose.x;data[o+2]=v.pose.y;data[o+3]=v.pose.z;data[o+4]=v.pose.angle;
      data[o+5]=TRAFFIC_STATES.indexOf(v.state??'driving');data[o+6]=v.braking?1:0;data[o+7]=v.inGarage?1:0;
      for(let j=0;j<NUMERIC_FIELDS.length;j++)data[o+8+j]=v[NUMERIC_FIELDS[j]]??NaN;
    }
    return {time:sim.time,count:n,packed:{header:{time:sim.time,completed:sim.completed,nextId:sim.nextId,target:sim.target,seed:sim.seed,spawnCredit:sim.spawnCredit,types:{...sim.types}},data,kinds,trips,awareness}};
  }
  reset(){const frame=this.capture();this.frames=[frame];this.states=frame.count;this.cursor=0;}
  record(){
    if(this.sim.time<this.frames[this.cursor].time-1e-6){this.reset();return;}
    if(this.sim.time<=this.frames[this.cursor].time+1e-6)return;
    while(this.frames.length>this.cursor+1)this.states-=this.frames.pop()!.count;
    const interval=this.sim.vehicles.length>500?5:this.sim.vehicles.length>120?2:.5;
    if(this.sim.time-this.end<interval-1e-6)return;
    const frame=this.capture();this.frames.push(frame);this.states+=frame.count;
    while(this.frames.length>1&&(this.frames.length>601||this.end-this.frames[0].time>300||this.states>160000))this.states-=this.frames.shift()!.count;
    this.cursor=this.frames.length-1;
  }
  seek(time:number){
    if(!Number.isFinite(time))return;let index=0;
    for(let i=1;i<this.frames.length;i++)if(Math.abs(this.frames[i].time-time)<Math.abs(this.frames[index].time-time))index=i;
    this.cursor=index;const frame=this.frames[index];
    if(frame.full)this.sim.restore(frame.full);
    else{
      const {header,data,kinds,trips,awareness}=frame.packed!,vehicles:Snapshot['vehicles']=[];
      for(let i=0;i<frame.count;i++){
        const o=i*STRIDE,v:Vehicle&{trip:Trip|undefined}={id:data[o],kind:kinds[i],trip:trips[i],aiAwareness:awareness[i]?.slice(),pose:{x:data[o+1],y:data[o+2],z:data[o+3],angle:data[o+4]},speed:0,state:TRAFFIC_STATES[data[o+5]],braking:!!data[o+6],inGarage:!!data[o+7]};
        for(let j=0;j<NUMERIC_FIELDS.length;j++){const n=data[o+8+j];(v as unknown as Record<string,number|undefined>)[NUMERIC_FIELDS[j]]=Number.isNaN(n)?undefined:n;}
        vehicles.push(v);
      }
      this.sim.restore({...header,vehicles});
    }
    this.sim.paused=true;
  }
}
