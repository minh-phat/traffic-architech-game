import type { Simulation, Vehicle } from '../simulation';
import { NUMERIC_FIELDS, STRIDE, TRAFFIC_STATES } from '../traffic-protocol';

/** One outstanding request, transferable buffers recycled, generation-tagged resets.
 * Physics never shares the WebGL/main-thread frame budget when Worker is available. */
export class TrafficRuntime {
  private worker:Worker|null=null; private epoch=0; private busy=false; private ready=false;
  private accumulator=0; private paused=false; private recycle:ArrayBuffer|undefined;
  private byId=new Map<number,Vehicle>();
  adoptionMs=0;
  status:'worker'|'main-thread'='main-thread';
  constructor(private sim:Simulation,private onFrame:()=>void){
    if(typeof Worker!=='undefined'){
      this.worker=new Worker(new URL('../traffic-worker.ts',import.meta.url),{type:'module'});
      this.status='worker';
      this.worker.onmessage=event=>this.receive(event.data);
      this.worker.onerror=()=>{this.worker?.terminate();this.worker=null;this.status='main-thread';this.busy=false;};
      this.restore();
    }
  }
  restore(){
    this.epoch++;this.busy=false;this.ready=false;this.accumulator=0;
    this.byId=new Map(this.sim.vehicles.map(v=>[v.id,v]));
    this.worker?.postMessage({type:'init',epoch:this.epoch,world:this.sim.world.serialize(),snapshot:this.sim.snapshot()});
  }
  advance(elapsed:number){
    if(this.sim.paused!==this.paused){this.paused=this.sim.paused;this.restore();}
    if(this.sim.paused)return;
    this.accumulator=Math.min(.2,this.accumulator+elapsed);
    if(this.worker){
      if(!this.ready||this.busy||this.accumulator<this.sim.integrationStep)return;
      const steps=Math.min(3,Math.floor(this.accumulator/this.sim.integrationStep));
      this.accumulator-=steps*this.sim.integrationStep;this.busy=true;
      this.worker.postMessage({type:'step',epoch:this.epoch,steps,target:this.sim.target,types:this.sim.types,buffer:this.recycle},this.recycle?[this.recycle]:[]);this.recycle=undefined;
    }else{
      const deadline=performance.now()+8;
      while(this.accumulator>=this.sim.integrationStep){this.sim.step();this.accumulator-=this.sim.integrationStep;if(performance.now()>=deadline)break;}
      this.onFrame();
    }
  }
  private receive(m:any){
    if(m.epoch!==this.epoch)return;
    if(m.type==='ready'){this.ready=true;return;}
    if(m.type!=='frame')return;
    if(this.sim.paused){this.restore();return;}
    this.busy=false;const started=performance.now();
    const data=new Float64Array(m.buffer);
    for(const meta of m.born){let v=this.byId.get(meta.id);if(!v){v={...meta,speed:0,pose:{x:0,y:0,z:0,angle:0}};this.byId.set(meta.id,v!);}else v.trip=meta.trip;}
    const vehicles=this.sim.vehicles;vehicles.length=m.count;
    const alive=new Set<number>();
    for(let i=0;i<m.count;i++){
      const o=i*STRIDE,id=data[o],v=this.byId.get(id)!;alive.add(id);vehicles[i]=v;
      v.pose.x=data[o+1];v.pose.y=data[o+2];v.pose.z=data[o+3];v.pose.angle=data[o+4];
      v.aiAwareness=m.awareness?.[i];
      v.state=TRAFFIC_STATES[data[o+5]];v.braking=!!data[o+6];v.inGarage=!!data[o+7];
      for(let j=0;j<NUMERIC_FIELDS.length;j++){const value=data[o+8+j];(v as unknown as Record<string,number|undefined>)[NUMERIC_FIELDS[j]]=Number.isNaN(value)?undefined:value;}
    }
    for(const id of this.byId.keys())if(!alive.has(id))this.byId.delete(id);
    Object.assign(this.sim,{time:m.time,completed:m.completed,nextId:m.nextId,seed:m.seed,spawnCredit:m.spawnCredit});
    Object.assign(this.sim.engine.metrics,m.metrics);
    this.recycle=m.buffer;this.onFrame();this.adoptionMs=performance.now()-started;
  }
  dispose(){this.worker?.terminate();this.worker=null;}
}
