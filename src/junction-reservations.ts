import { SPECS, type Pose, type Vehicle, type VehicleKind } from './simulation';
import { angleDelta, clamp, type TrafficLane, type TrafficNetwork } from './traffic-network';

const STEP=.75, STRIDE=8, OFFSET_STEP=.125, TIME_GAP=.4;
export const JUNCTION_EXIT_GUARD=8;
const KIND_INDEX:Record<VehicleKind,number>={bike:0,car:1,truck:2};
type Profile={data:Float64Array;minX:number;maxX:number;minZ:number;maxZ:number};
// Both orientations in one immutable array; cache hits allocate no reversed objects.
type Band=Float64Array;

/** Earliest possible arrival with bounded acceleration; never assumes a stopped
 * opponent has already cleared a conflict. Used only as an admission prediction. */
function earliest(distance:number,speed:number,accel:number,limit:number){
  if(distance<=0)return 0;
  const top=Math.max(speed,limit),accelerate=Math.max(0,(top-speed)/accel),ramp=speed*accelerate+.5*accel*accelerate*accelerate;
  return distance<=ramp?(Math.sqrt(speed*speed+2*accel*distance)-speed)/accel:accelerate+(distance-ramp)/Math.max(.1,top);
}

/** Lazy, bounded atlas of swept body footprints. Geometry includes the entrance
 * and exit, actual vehicle kind, and a conservative 12.5 cm lateral bucket.
 * Runtime work is local interval comparison, not future simulation of every pair. */
export class JunctionReservations {
  private profiles=new Map<number,Profile>();
  private shapeIds=new Map<number,number>();
  private shapes=new Map<string,number>();
  private pairs=new Map<string,Band|null>();
  queries=0;cacheMisses=0;
  constructor(private network:TrafficNetwork){}
  beginStep(){this.queries=0;this.cacheMisses=0;}
  get profileCount(){return this.profiles.size;}
  get pairCount(){return this.pairs.size;}
  /** Junction-local geometry signatures let repeated crossroads share the same
   * atlas. Translation never changes collision ranges. Millimetre quantization
   * is covered by the footprint's 8 cm margin. */
  private shape(c:TrafficLane){
    const cached=this.shapeIds.get(c.id);if(cached!==undefined)return cached;
    const center=this.network.junctions[c.junction].center;
    const start=-Math.min(8,this.network.lanes[c.incoming].total),end=c.total+Math.min(JUNCTION_EXIT_GUARD,this.network.lanes[c.outgoing].total);
    const values=[Math.round(start*1000),Math.round(c.total*1000),Math.round(end*1000)];
    const p:Pose={x:0,y:0,z:0,angle:0};
    for(let s=start;s<end+STEP;s+=STEP){
      this.at(c,Math.min(s,end),0,p);
      values.push(Math.round((p.x-center.x)*1000),Math.round((p.z-center.z)*1000),Math.round((p.y-center.y)*1000),Math.round(Math.sin(p.angle)*10000),Math.round(Math.cos(p.angle)*10000));
    }
    const signature=values.join(',');let id=this.shapes.get(signature);
    if(id===undefined){id=this.shapes.size;this.shapes.set(signature,id);}
    this.shapeIds.set(c.id,id);return id;
  }
  private key(lane:TrafficLane,kind:VehicleKind,offset:number){
    const bucket=clamp(Math.round(offset/OFFSET_STEP),-127,127);
    return this.shape(lane)*1024+KIND_INDEX[kind]*256+bucket+128;
  }
  private offset(v:Vehicle,c:TrafficLane){return v.reservation===c.id?v.reservationOffset??v.offset??0:v.offset??0;}
  progress(v:Vehicle,c:TrafficLane){
    const leg=v.trip?.legs[v.leg??0];
    if(!leg)return Infinity;
    if(leg.lane===c.id)return v.s??0;
    if(leg.lane===c.incoming)return (v.s??0)-this.network.lanes[c.incoming].total;
    if(leg.lane===c.outgoing)return c.total+(v.s??0);
    return Infinity; // The vehicle has moved on to another road/driveway.
  }
  private at(c:TrafficLane,s:number,offset:number,out:Pose){
    if(s<0){const incoming=this.network.lanes[c.incoming];return incoming.at(incoming.total+s,offset,out);}
    if(s>c.total)return this.network.lanes[c.outgoing].at(s-c.total,offset,out);
    return c.at(s,offset,out);
  }
  private profile(key:number,c:TrafficLane,kind:VehicleKind,offset:number){
    const cached=this.profiles.get(key);if(cached)return cached;
    const center=this.network.junctions[c.junction].center;
    const spec=SPECS[kind],lateral=Math.round(offset/OFFSET_STEP)*OFFSET_STEP;
    const start=-Math.min(8,this.network.lanes[c.incoming].total),end=c.total+Math.min(JUNCTION_EXIT_GUARD,this.network.lanes[c.outgoing].total);
    const count=Math.ceil((end-start)/STEP)+1,data=new Float64Array(count*STRIDE);
    const pose:Pose={x:0,y:0,z:0,angle:0},before={...pose},after={...pose};
    let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
    for(let i=0;i<count;i++){
      const s=Math.min(end,start+i*STEP),o=i*STRIDE;
      this.at(c,s,lateral,pose);this.at(c,Math.max(start,s-STEP/2),lateral,before);this.at(c,Math.min(end,s+STEP/2),lateral,after);
      const yaw=Math.max(Math.abs(angleDelta(pose.angle-before.angle)),Math.abs(angleDelta(after.angle-pose.angle)));
      const halfLength=spec.length/2+STEP/2+.12+spec.width/2*Math.sin(yaw);
      const halfWidth=spec.width/2+.08+OFFSET_STEP/2+spec.length/2*Math.sin(yaw);
      const fx=Math.sin(pose.angle),fz=Math.cos(pose.angle),rx=Math.abs(fx)*halfLength+Math.abs(fz)*halfWidth,rz=Math.abs(fz)*halfLength+Math.abs(fx)*halfWidth;
      data[o]=pose.x-center.x;data[o+1]=pose.z-center.z;data[o+2]=fx;data[o+3]=fz;data[o+4]=halfLength;data[o+5]=halfWidth;data[o+6]=s;data[o+7]=pose.y-center.y;
      minX=Math.min(minX,pose.x-center.x-rx);maxX=Math.max(maxX,pose.x-center.x+rx);minZ=Math.min(minZ,pose.z-center.z-rz);maxZ=Math.max(maxZ,pose.z-center.z+rz);
    }
    const result={data,minX,maxX,minZ,maxZ};
    if(this.profiles.size>=4096)this.profiles.delete(this.profiles.keys().next().value!);
    this.profiles.set(key,result);return result;
  }
  private band(a:Vehicle,ca:TrafficLane,b:Vehicle,cb:TrafficLane,ka:number,kb:number){
    const reversed=ka>kb,key=reversed?`${kb}/${ka}`:`${ka}/${kb}`;
    const cached=this.pairs.get(key);if(cached!==undefined)return cached;
    this.cacheMisses++;
    const pa=this.profile(ka,ca,a.kind,this.offset(a,ca)),pb=this.profile(kb,cb,b.kind,this.offset(b,cb));
    let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity;
    if(pa.maxX>=pb.minX&&pb.maxX>=pa.minX&&pa.maxZ>=pb.minZ&&pb.maxZ>=pa.minZ){
      const x=pa.data,y=pb.data;
      for(let i=0;i<x.length;i+=STRIDE)for(let j=0;j<y.length;j+=STRIDE){
        const dx=y[j]-x[i],dz=y[j+1]-x[i+1];
        if(Math.abs(x[i+7]-y[j+7])>2.4||Math.abs(dx)>x[i+4]+x[i+5]+y[j+4]+y[j+5]||Math.abs(dz)>x[i+4]+x[i+5]+y[j+4]+y[j+5])continue;
        const cross=Math.abs(x[i+2]*y[j+3]-x[i+3]*y[j+2]),dot=Math.abs(x[i+2]*y[j+2]+x[i+3]*y[j+3]);
        if(Math.abs(dx*x[i+2]+dz*x[i+3])>x[i+4]+y[j+4]*dot+y[j+5]*cross
          ||Math.abs(dx*x[i+3]-dz*x[i+2])>x[i+5]+y[j+4]*cross+y[j+5]*dot
          ||Math.abs(dx*y[j+2]+dz*y[j+3])>y[j+4]+x[i+4]*dot+x[i+5]*cross
          ||Math.abs(dx*y[j+3]-dz*y[j+2])>y[j+5]+x[i+4]*cross+x[i+5]*dot)continue;
        a0=Math.min(a0,x[i+6]-STEP/2);a1=Math.max(a1,x[i+6]+STEP/2);
        b0=Math.min(b0,y[j+6]-STEP/2);b1=Math.max(b1,y[j+6]+STEP/2);
      }
    }
    const result=a0===Infinity?null:new Float64Array(reversed?[b0,b1,a0,a1,a0,a1,b0,b1]:[a0,a1,b0,b1,b0,b1,a0,a1]);
    if(this.pairs.size>=16384)this.pairs.delete(this.pairs.keys().next().value!);
    this.pairs.set(key,result);return result;
  }
  /** True means their remaining swept conflict ranges can overlap in time.
   * Passed ranges release immediately; braking/stopped vehicles retain an open
   * end, so a timeout never makes a blocked vehicle disappear from the model. */
  conflicts(a:Vehicle,ca:TrafficLane,b:Vehicle,cb:TrafficLane){
    if(ca.junction!==cb.junction)return false;
    // Same path is a following problem, handled at 30 Hz by the body/gap checks.
    if(ca.id===cb.id)return false;
    this.queries++;
    const ka=this.key(ca,a.kind,this.offset(a,ca)),kb=this.key(cb,b.kind,this.offset(b,cb));
    const band=this.band(a,ca,b,cb,ka,kb);if(!band)return false;
    const i=ka>kb?4:0,ap=this.progress(a,ca),bp=this.progress(b,cb);
    const a0=band[i],a1=band[i+1],b0=band[i+2],b1=band[i+3];
    if(ap>a1||bp>b1)return false;
    const sa=SPECS[a.kind],sb=SPECS[b.kind];
    const ae=earliest(a0-ap,a.speed,sa.accel,Math.min(ca.speed,a.desiredSpeed??sa.speed));
    const be=earliest(b0-bp,b.speed,sb.accel,Math.min(cb.speed,b.desiredSpeed??sb.speed));
    const ax=a.speed<.2||(a.acceleration??0)<-.5?Infinity:Math.max(0,a1-ap)/Math.max(.15,a.speed*.65)+TIME_GAP;
    const bx=b.speed<.2||(b.acceleration??0)<-.5?Infinity:Math.max(0,b1-bp)/Math.max(.15,b.speed*.65)+TIME_GAP;
    return !(ax+TIME_GAP<be||bx+TIME_GAP<ae);
  }
}
