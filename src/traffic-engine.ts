import { passingRestrictionMask, STOP_CAUSES } from './vehicle-diagnostics';
import { AI_REASONS, recordAwareness } from './vehicle-ai-awareness';
import { JunctionReservations, JUNCTION_EXIT_GUARD } from './junction-reservations';
import { SPECS, signalState, type Pose, type Simulation, type Vehicle, type VehicleKind, type World } from './simulation';
import { TrafficNetwork, clamp, angleDelta, type TrafficLane, type Trip } from './traffic-network';

const BODY_GAP=.06;
const BODY_RADIUS={bike:1.08,car:2.15,truck:3.41};
// Cantor pairing of signed cell coordinates keeps local maps in V8's small
// integer range without string keys or a fixed world-bound aliasing constraint.
function cellKey(x:number,z:number){const a=x<0?-2*x-1:2*x,b=z<0?-2*z-1:2*z,sum=a+b;return sum*(sum+1)/2+b;}
function priorityRank(x:TrafficLane){return x.light?0:x.circulating?100:x.enteringRoundabout?-20:(x.control==='yield'||x.control==='stop'?-10:0)+x.priority*10;}
/** Four separating axes, including full vehicle length when turning. */
export function bodiesOverlap(a:Pose,ak:VehicleKind,b:Pose,bk:VehicleKind,margin=BODY_GAP){
  if(Math.abs(a.y-b.y)>2.4)return false;
  const sa=SPECS[ak],sb=SPECS[bk],dx=b.x-a.x,dz=b.z-a.z;
  const radius=BODY_RADIUS[ak]+BODY_RADIUS[bk]+margin*2;
  if(Math.abs(dx)>radius||Math.abs(dz)>radius)return false;
  return overlappingAxes(a,ak,b,bk,margin,Math.sin(a.angle),Math.cos(a.angle),Math.sin(b.angle),Math.cos(b.angle));
}
function overlappingAxes(a:Pose,ak:VehicleKind,b:Pose,bk:VehicleKind,margin:number,ax:number,az:number,bx:number,bz:number){
  const sa=SPECS[ak],sb=SPECS[bk],dx=b.x-a.x,dz=b.z-a.z;
  const cross=Math.abs(ax*bz-az*bx),dot=Math.abs(ax*bx+az*bz),al=sa.length/2+margin,aw=sa.width/2+margin,bl=sb.length/2+margin,bw=sb.width/2+margin;
  return Math.abs(dx*ax+dz*az)<al+bl*dot+bw*cross&&Math.abs(dx*az-dz*ax)<aw+bl*cross+bw*dot
    &&Math.abs(dx*bx+dz*bz)<bl+al*dot+aw*cross&&Math.abs(dx*bz-dz*bx)<bw+al*cross+aw*dot;
}

/** Numeric cell keys + reusable linked storage; queries allocate no per-car arrays. */
class FleetGrid {
  private heads=new Map<number,number>(); private next=new Int32Array(16384); private vehicles:Vehicle[]=[];
  private key(x:number,z:number){return cellKey(Math.floor(x/10),Math.floor(z/10));}
  build(vehicles:Vehicle[]){this.vehicles=vehicles;this.heads.clear();if(vehicles.length>this.next.length)this.next=new Int32Array(2**Math.ceil(Math.log2(vehicles.length+1)));for(let i=0;i<vehicles.length;i++)this.insert(i);}
  insert(i:number){const v=this.vehicles[i];if(v.arrived||v.inGarage)return;const k=this.key(v.pose.x,v.pose.z);this.next[i]=this.heads.get(k)??-1;this.heads.set(k,i);}
  query(x:number,z:number,radius:number,out:Vehicle[]){this.queryBounds(x-radius,z-radius,x+radius,z+radius,out);}
  queryBounds(minX:number,minZ:number,maxX:number,maxZ:number,out:Vehicle[]){
    out.length=0;
    for(let i=Math.floor(minX/10);i<=Math.floor(maxX/10);i++)for(let j=Math.floor(minZ/10);j<=Math.floor(maxZ/10);j++){
      let index=this.heads.get(cellKey(i,j))??-1;
      while(index>=0){const v=this.vehicles[index];if(!v.arrived&&!v.inGarage)out.push(v);index=this.next[index];}
    }
  }

}
export type TrafficMetrics={stepMs:number;decisions:number;bodyChecks:number;spawnAttempts:number;queued:number;active:number;junctionChecks:number;junctionPairs:number;junctionCacheMisses:number;junctionProfiles:number;junctionPairCache:number;junctionOccupants:number};
export class TrafficEngine {
  readonly network:TrafficNetwork;
  metrics:TrafficMetrics={stepMs:0,decisions:0,bodyChecks:0,spawnAttempts:0,queued:0,active:0,junctionChecks:0,junctionPairs:0,junctionCacheMisses:0,junctionProfiles:0,junctionPairCache:0,junctionOccupants:0};
  private grid=new FleetGrid(); private near:Vehicle[]=[]; private spawnNear:Vehicle[]=[];
  readonly junctionReservations:JunctionReservations;
  private reservations=new Map<number,Vehicle[]>();
  private approaches=new Map<number,Vehicle[]>();
  private nearFx=new Float64Array(128);private nearFz=new Float64Array(128);
  private bodyNear:number[]=[];private headingX=0;private headingZ=1;
  private exitBays=new Map<number,Pose>();
  private candidate:Pose={x:0,y:0,z:0,angle:0}; private middle:Pose={x:0,y:0,z:0,angle:0};
  constructor(world:World){this.network=new TrafficNetwork(world);this.junctionReservations=new JunctionReservations(this.network);}
  clearTransient(){this.reservations.clear();this.approaches.clear();}
  /** Public trip factory is also used by deterministic scenario tests. */
  createVehicle(id:number,kind:VehicleKind,trip:Trip):Vehicle{
    const leg=trip.legs[0],lane=this.network.lanes[leg.lane];
    // One stable object layout prevents megamorphic hot-loop property access as
    // different cars acquire braking, queue and reservation state at different times.
    return {id,kind,trip,leg:0,s:leg.start,offset:0,targetOffset:0,speed:0,pose:lane.at(leg.start),
      state:'driving',waiting:0,travelled:0,decisionAt:0,desiredSpeed:SPECS[kind].speed*(.94+(id%13)/100),
      velocity:0,acceleration:0,steering:0,indicator:0,braking:false,arrived:false,inGarage:false,
      stopTime:0,stoppedAt:undefined,approachTime:undefined,approachLane:undefined,targetSpeed:0,
      reservation:undefined,reservationOffset:undefined,junctionRetryAt:undefined,tailClearance:undefined,
      aiAwareness:[],stopCause:undefined,commandedSpeed:undefined,lateralVelocity:0,blockerId:undefined,passingId:undefined,reason:undefined};
  }
  private spawn(sim:Simulation,dt:number){
    const deficit=Math.max(0,Math.min(10000,Math.round(sim.target))-sim.vehicles.length);
    sim.spawnCredit=Math.min(8,sim.spawnCredit+dt*Math.min(120,Math.max(4,deficit/8)));
    if(!deficit){sim.spawnCredit=0;return;}
    const homes=this.network.homes;if(homes.length<2)return;
    let attempts=Math.min(8,Math.floor(sim.spawnCredit));
    const kinds:VehicleKind[]=[];for(const k of ['bike','car','truck'] as const)if(sim.types[k])for(let j=0;j<(k==='bike'?7:k==='car'?2:1);j++)kinds.push(k);
    if(!kinds.length)return;
    while(attempts--&&sim.vehicles.length<sim.target){
      sim.spawnCredit--;this.metrics.spawnAttempts++;
      const from=Math.floor(sim.random()*homes.length),to=Math.floor(sim.random()*homes.length),kind=kinds[Math.floor(sim.random()*kinds.length)];
      if(from===to)continue;
      const access=homes[from],pose=this.network.lanes[access.departure].at(0);
      this.grid.query(pose.x,pose.z,9,this.spawnNear);
      if(this.spawnNear.some(v=>bodiesOverlap(pose,kind,v.pose,v.kind,.5)))continue;
      const trip=this.network.plan(from,to,kind);if(!trip)continue;
      const v=this.createVehicle(sim.nextId++,kind,trip);sim.vehicles.push(v);this.grid.insert(sim.vehicles.length-1);
    }
  }
  private lane(v:Vehicle){return this.network.lanes[v.trip!.legs[v.leg??0].lane];}
  private nextLane(v:Vehicle,delta=1){const leg=v.trip?.legs[(v.leg??0)+delta];return leg?this.network.lanes[leg.lane]:undefined;}
  private remaining(v:Vehicle){return v.trip!.legs[v.leg??0].end-(v.s??0);}
  private connector(v:Vehicle){const lane=this.lane(v);return lane.type==='junction'?lane:this.nextLane(v)?.type==='junction'?this.nextLane(v):undefined;}
  private prepare(sim:Simulation){
    for(const list of this.reservations.values())list.length=0;
    for(const list of this.approaches.values())list.length=0;
    for(const v of sim.vehicles){
      if(!v.trip||v.arrived)continue;
      if(v.reservation!==undefined){const c=this.network.lanes[v.reservation];let list=this.reservations.get(c.junction);if(!list)this.reservations.set(c.junction,list=[]);list.push(v);}
      const lane=this.lane(v),c=this.nextLane(v);
      if(lane.type==='road'&&c?.type==='junction'&&this.remaining(v)<Math.max(18,v.speed*2+6)){
        if(v.approachLane!==c.id){v.approachLane=c.id;v.approachTime=sim.time;v.stopTime=0;}
        let list=this.approaches.get(c.junction);if(!list)this.approaches.set(c.junction,list=[]);list.push(v);
      }
    }
  }
  private signalAllows(v:Vehicle,c:TrafficLane,time:number){
    if(!c.light)return true;const state=signalState(time,c.light,c.vertical,c.turn);
    if(state==='green')return true;
    // Yellow means stop unless the front is already past the stop line. Existing
    // junction occupants continue clearing it regardless of subsequent phases.
    return state==='yellow'&&this.remaining(v)<SPECS[v.kind].length/2+.08;
  }
  private canEnter(v:Vehicle,c:TrafficLane,sim:Simulation){
    this.metrics.junctionChecks++;
    if(!this.signalAllows(v,c,sim.time)){v.state='red-light';v.reason='Dừng trước vạch đèn tín hiệu';return false;}
    if(!c.light&&c.control==='stop'&&v.stoppedAt!==c.id){v.state='stop-sign';v.reason='Dừng hẳn theo biển STOP';return false;}
    const occupants=this.reservations.get(c.junction)??[];
    for(const other of occupants)if(other!==v&&other.reservation!==undefined&&this.junctionReservations.conflicts(v,c,other,this.network.lanes[other.reservation])){recordAwareness(v,other.id,AI_REASONS.junction);v.state='yielding';v.reason='Nhường xe đang qua giao lộ';v.blockerId=other.id;return false;}
    const out=this.network.lanes[c.outgoing],start=out.startPose,spec=SPECS[v.kind];
    this.grid.query(start.x,start.z,spec.length+5,this.spawnNear);
    // Reserve a reachable exit corridor, not an unrelated free stripe. The same
    // offset is held while crossing; a vehicle cannot invalidate its footprint by
    // weaving sideways after admission.
    const bound=Math.max(0,(Math.min(c.width,out.width)-spec.width)/2-.18);
    const lateral=clamp(v.offset??0,-bound,bound);
    const bayKey=out.id*3+(v.kind==='bike'?0:v.kind==='car'?1:2);
    let bay=this.exitBays.get(bayKey);if(!bay){bay=out.at(Math.min(out.total,spec.length/2+1));this.exitBays.set(bayKey,bay);}
    this.candidate.x=bay.x+Math.cos(bay.angle)*lateral;this.candidate.z=bay.z-Math.sin(bay.angle)*lateral;this.candidate.y=bay.y;this.candidate.angle=bay.angle;
    const exitFree=!this.spawnNear.some(o=>{
      if(o===v||!bodiesOverlap(this.candidate,v.kind,o.pose,o.kind,.15))return false;
      recordAwareness(v,o.id,AI_REASONS.exit);return true;
    });
    if(!exitFree){v.state='exit-blocked';v.reason='Đợi đủ chỗ cho cả thân xe ở phía ra';return false;}
    const waiting=this.approaches.get(c.junction)??[];
    const p=this.lane(v).endPose,forward={x:Math.sin(p.angle),z:Math.cos(p.angle)};
    for(const other of waiting){
      if(other===v||other.arrived||other.reservation!==undefined)continue;
      const oc=this.nextLane(other)!;if(oc.incoming===c.incoming||!this.signalAllows(other,oc,sim.time))continue;
      if(!oc.light&&oc.control==='stop'&&other.stoppedAt!==oc.id)continue;
      const distance=this.remaining(other)-SPECS[other.kind].length/2;
      if(distance/Math.max(2,other.speed)>=3.5)continue;
      // A stopped low-priority approach cannot veto a circulating/main-road car.
      let otherFirst=priorityRank(oc)>priorityRank(c);
      if(c.mode==='all-way-stop'||c.mode==='zipper')otherFirst=(other.approachTime??sim.time)<(v.approachTime??sim.time)||other.approachTime===v.approachTime&&other.id<v.id;
      else if(priorityRank(oc)===priorityRank(c)){
        const op=this.lane(other).endPose,dx=op.x-p.x,dz=op.z-p.z;
        const onRight=dx*forward.z-dz*forward.x>1;
        otherFirst=c.turn==='left'&&oc.turn!=='left'||onRight;
        if(!otherFirst&&Math.abs(dx*forward.z-dz*forward.x)<=1)otherFirst=other.id<v.id;
      }
      if(priorityRank(oc)===priorityRank(c)&&Math.max(v.waiting??0,other.waiting??0)>4){
        otherFirst=(other.approachTime??sim.time)<(v.approachTime??sim.time)||other.approachTime===v.approachTime&&other.id<v.id;
      }
      // A waiting approach blocked by an already admitted stream cannot veto a
      // compatible stream. This breaks four-way circular waits without ignoring
      // priority for vehicles that are actually able to cross.
      if(otherFirst&&this.junctionReservations.conflicts(v,c,other,oc)){
        const held=occupants.some(owner=>owner!==other&&owner.reservation!==undefined&&this.junctionReservations.conflicts(other,oc,owner,this.network.lanes[owner.reservation]));
        if(held)continue;
        recordAwareness(v,other.id,AI_REASONS.junction);
        v.state='yielding';v.reason=c.enteringRoundabout?'Nhường xe trong vòng xoay':'Nhường nhánh có quyền ưu tiên';v.blockerId=other.id;return false;}
    }
    return true;
  }
  /** Longitudinal safety for a proposed continuous lateral corridor. */
  private corridorSpeed(v:Vehicle,lateral:number,desired:number,dt:number){
    const spec=SPECS[v.kind],p=v.pose,fx=this.headingX,fz=this.headingZ;
    const sideGap=.18+Math.min(.15,v.speed*.015);
    const shift=lateral-(v.offset??0),lo=Math.min(0,shift),hi=Math.max(0,shift);
    let allowed=desired;v.blockerId=undefined;
    for(let i=0;i<this.near.length;i++){
      const o=this.near[i];
      if(o===v||Math.abs(o.pose.y-p.y)>2.4)continue;
      const dx=o.pose.x-p.x,dz=o.pose.z-p.z,long=dx*fx+dz*fz,side=dx*fz-dz*fx;
      const other=SPECS[o.kind],ox=this.nearFx[i],oz=this.nearFz[i];
      const dot=fx*ox+fz*oz,cross=ox*fz-oz*fx,aligned=dot>.85;
      const extent=other.width/2*Math.abs(dot)+other.length/2*Math.abs(cross);
      const length=other.length/2*Math.abs(dot)+other.width/2*Math.abs(cross);
      if(long<0){
        if(side+extent<lo-spec.width/2-sideGap||side-extent>hi+spec.width/2+sideGap)continue;
        if(Math.abs(shift)>.08&&long+length+spec.length/2> -Math.max(1,(o.speed-v.speed)*1.5)){recordAwareness(v,o.id,AI_REASONS.steering);return -1;}
        continue;
      }
      const gap=long-length-spec.length/2-.45;
      const timeToBody=Math.max(0,gap)/Math.max(.5,v.speed-(aligned?o.speed:0));
      const futureShift=Math.sign(shift)*Math.min(Math.abs(shift),spec.lateralSpeed*timeToBody);
      if(side+extent<futureShift-spec.width/2-sideGap||side-extent>futureShift+spec.width/2+sideGap)continue;
      recordAwareness(v,o.id,Math.abs(shift)>.08?AI_REASONS.steering:AI_REASONS.following);
      const leader=aligned?o.speed:0;
      // Safe-speed envelope accounts for reaction time and the leader's braking
      // distance. Hard geometry commit below remains authoritative every tick.
      const safe=Math.max(0,-spec.brake*spec.headway+Math.sqrt((spec.brake*spec.headway)**2+leader*leader+2*spec.brake*Math.max(0,gap)));
      const cap=Math.min(safe,Math.max(0,gap/Math.max(dt,.25)+leader));
      if(cap<allowed){allowed=cap;v.blockerId=o.id;}
    }
    return allowed;
  }
  private decide(v:Vehicle,sim:Simulation){
    this.metrics.decisions++;
    const lane=this.lane(v),spec=SPECS[v.kind],remaining=this.remaining(v),next=this.nextLane(v);
    let desired=Math.min(v.desiredSpeed??spec.speed,lane.speed,lane.road?.speedLimit??Infinity);
    if(next)desired=Math.min(desired,Math.sqrt(next.speed**2+2*spec.brake*Math.max(0,remaining-3)));
    const bound=Math.max(0,(lane.width-spec.width)/2-.18);
    const preferred=v.kind==='bike'?bound*.75:-bound*.15;
    const nextBound=next?Math.max(0,(next.width-spec.width)/2-.18):bound;
    const usable=remaining<14?Math.min(bound,nextBound):bound;
    let target=clamp(v.targetOffset??preferred,-usable,usable),speed=this.corridorSpeed(v,target,desired,sim.integrationStep);
    const blocker=v.blockerId;
    v.state=lane.type==='arrival'?'arriving':speed<desired-.5?'following':'driving';v.reason=undefined;
    const canPass=passingRestrictionMask(v,lane,remaining)===0;
    if(canPass){
      let score=speed-Math.abs(target-preferred)*.06;
      // Width-based candidates allow a bike and truck to share one formal lane.
      // Entire lateral transition is checked, not just the destination stripe.
      for(const candidate of [preferred,-bound,0,bound]){
        if(blocker!==undefined){
          const leader=this.near.find(o=>o.id===blocker);
          if(leader&&leader.indicator!==-1){
            const fx=Math.sin(v.pose.angle),fz=Math.cos(v.pose.angle);
            const leaderOffset=(v.offset??0)+(leader.pose.x-v.pose.x)*fz-(leader.pose.z-v.pose.z)*fx;
            if(candidate>leaderOffset-.1)continue; // normal overtaking is to the left
          }
        }
        const value=this.corridorSpeed(v,candidate,desired,sim.integrationStep);
        const nextScore=value-Math.abs(candidate-(v.offset??0))*.25-Math.abs(candidate-preferred)*.06;
        if(value>=0&&nextScore>score+.65){score=nextScore;target=candidate;speed=value;v.passingId=blocker;}
      }
    }
    const overtaken=this.near.find(o=>o.id===v.passingId);
    const cleared=!overtaken||(overtaken.pose.x-v.pose.x)*Math.sin(v.pose.angle)+(overtaken.pose.z-v.pose.z)*Math.cos(v.pose.angle)<-(spec.length+SPECS[overtaken.kind].length)/2-2;
    if(canPass&&cleared&&speed>=desired-.2&&Math.abs(target-preferred)>.25){
      const back=this.corridorSpeed(v,preferred,desired,sim.integrationStep);
      if(back>=desired-.1){target=preferred;speed=back;v.passingId=undefined;}
    }
    // Keep a stable passing line; avoid oscillating around a slow leader.
    v.targetOffset=target;v.targetSpeed=Math.max(0,speed);v.blockerId=blocker;
    if(lane.type==='road'&&Math.abs(target-preferred)>.35&&speed>0.5){v.state='passing';v.reason='Đủ khoảng trống ngang và dọc trong phần đường cùng chiều';}
    const tick=Math.floor((sim.time+1e-7)/sim.integrationStep);
    const delay=1+((v.id-tick-1)%6+6)%6;
    v.decisionAt=(tick+delay)*sim.integrationStep;
  }
  private safe(v:Vehicle,next:Pose){
    const old=v.pose,delta=angleDelta(next.angle-old.angle),distance=Math.hypot(next.x-old.x,next.z-old.z);
    const samples=Math.max(1,Math.ceil((distance+Math.abs(delta)*SPECS[v.kind].length/2)/.15));
    const bodyNear=this.bodyNear;bodyNear.length=0;
    for(let i=0;i<this.near.length;i++){
      const o=this.near[i];if(o===v||o.arrived)continue;
      const radius=BODY_RADIUS[v.kind]+BODY_RADIUS[o.kind]+distance+.15;
      if(Math.abs(o.pose.x-old.x)<=radius&&Math.abs(o.pose.z-old.z)<=radius&&Math.abs(o.pose.y-old.y)<=2.4)bodyNear.push(i);
    }
    if(!bodyNear.length)return true;
    for(let i=1;i<=samples;i++){
      const t=i/samples;this.middle.x=old.x+(next.x-old.x)*t;this.middle.y=old.y+(next.y-old.y)*t;this.middle.z=old.z+(next.z-old.z)*t;this.middle.angle=old.angle+delta*t;
      const fx=Math.sin(this.middle.angle),fz=Math.cos(this.middle.angle);
      for(const index of bodyNear){
        const o=this.near[index];this.metrics.bodyChecks++;
        if(overlappingAxes(this.middle,v.kind,o.pose,o.kind,BODY_GAP,fx,fz,this.nearFx[index],this.nearFz[index])){recordAwareness(v,o.id,AI_REASONS.collision);return false;}
      }
    }
    return true;
  }
  private reserve(v:Vehicle,c:TrafficLane,offset:number){
    if(v.reservation===c.id)return;
    v.reservationOffset=offset;v.targetOffset=offset;
    v.reservation=c.id;v.tailClearance=undefined;
    let list=this.reservations.get(c.junction);if(!list)this.reservations.set(c.junction,list=[]);if(!list.includes(v))list.push(v);
  }
  private move(v:Vehicle,sim:Simulation,dt:number){
    const previousAwareness=v.aiAwareness??[];
    const previousJunction:number[]=[];
    for(let i=0;i<previousAwareness.length;i+=2){
      const flags=previousAwareness[i+1]&(AI_REASONS.junction|AI_REASONS.exit);
      if(flags)previousJunction.push(previousAwareness[i],flags);
    }
    previousAwareness.length=0;v.aiAwareness=previousAwareness;
    const lane=this.lane(v),spec=SPECS[v.kind],oldSpeed=v.speed,oldAngle=v.pose.angle,remaining=this.remaining(v),next=this.nextLane(v);
    const fx=this.headingX=Math.sin(oldAngle),fz=this.headingZ=Math.cos(oldAngle);
    const front=Math.max(9,v.speed*1.6+8),back=9,side=Math.max(9,lane.width+3),half=(front+back)/2;
    const cx=v.pose.x+fx*(front-back)/2,cz=v.pose.z+fz*(front-back)/2;
    const hx=Math.abs(fx)*half+Math.abs(fz)*side,hz=Math.abs(fz)*half+Math.abs(fx)*side;
    this.grid.queryBounds(cx-hx,cz-hz,cx+hx,cz+hz,this.near);
    if(this.near.length>this.nearFx.length){const capacity=2**Math.ceil(Math.log2(this.near.length));this.nearFx=new Float64Array(capacity);this.nearFz=new Float64Array(capacity);}
    for(let i=0;i<this.near.length;i++){this.nearFx[i]=Math.sin(this.near[i].pose.angle);this.nearFz[i]=Math.cos(this.near[i].pose.angle);}
    const previousState=v.state,previousReason=v.reason,previousBlocker=v.blockerId;
    let decided=false;
    if(sim.time+1e-8>=(v.decisionAt??0)){this.decide(v,sim);decided=true;}
    if(v.reservation!==undefined)v.targetOffset=v.reservationOffset??v.offset??0;
    let desired=Math.min(v.targetSpeed??0,this.corridorSpeed(v,v.targetOffset??0,v.desiredSpeed??spec.speed,dt));
    // Reconsider a safe steering corridor immediately when a new hazard appears,
    // rather than waiting for the staggered driver decision tick.
    if(!decided&&desired<v.speed-spec.emergencyBrake*dt){
      this.decide(v,sim);
      if(v.reservation!==undefined)v.targetOffset=v.reservationOffset??v.offset??0;
      desired=Math.min(v.targetSpeed??0,this.corridorSpeed(v,v.targetOffset??0,v.desiredSpeed??spec.speed,dt));
    }
    let limit=next?Infinity:remaining,enter=true;
    if(next?.type==='junction'&&remaining<Math.max(20,v.speed*v.speed/(2*spec.brake)+spec.length+3)){
      if(v.speed<.08&&remaining<=spec.length/2+1.3){v.stopTime=(v.stopTime??0)+dt;if(v.stopTime>=1)v.stoppedAt=next.id;}
      enter=v.reservation===next.id;
      if(!enter&&sim.time+1e-8>=(v.junctionRetryAt??0)){
        enter=this.canEnter(v,next,sim);
        v.junctionRetryAt=enter?undefined:sim.time+.12+(v.id%3)*.01;
      }else if(!enter){v.state=previousState;v.reason=previousReason;v.blockerId=previousBlocker;for(let i=0;i<previousJunction.length;i+=2)recordAwareness(v,previousJunction[i],previousJunction[i+1]);}
      if(!enter){limit=Math.max(0,remaining-spec.length/2-.5);desired=Math.min(desired,Math.sqrt(2*spec.brake*limit));}
    }
    if(lane.type==='departure'){
      // A vehicle leaving private property yields before its nose enters the road.
      desired=Math.min(desired,2.5);
    }
    v.commandedSpeed=Math.max(0,desired);
    const accel=clamp((Math.max(0,desired)-v.speed)/dt,-spec.emergencyBrake,spec.accel);
    // A required full stop takes precedence over the braking cap and must not
    // advance by half a step. Other speed reductions retain smooth motion.
    const emergency=desired<=.08&&v.speed>spec.emergencyBrake*dt;
    const speed=emergency?0:Math.max(0,v.speed+accel*dt);
    const travel=Math.min(limit,emergency?speed*dt:(v.speed+speed)/2*dt);
    let leg=v.leg??0,s=(v.s??0)+travel,offset=v.offset??0;
    const lateralDelta=clamp((v.targetOffset??0)-offset,-spec.lateralSpeed*dt,spec.lateralSpeed*dt);
    const nextOffset=offset+lateralDelta*Math.min(1,travel/(dt*2||1));
    let targetLane=lane;
    if(s>v.trip!.legs[leg].end&&next&&enter){s=next.type==='road'?v.trip!.legs[leg+1].start+(s-v.trip!.legs[leg].end):s-v.trip!.legs[leg].end;leg++;targetLane=next;}
    // Connectors inherit the actual lateral position; taper as a function of distance,
    // not time, so stopped vehicles never slide sideways or snap to the centre.
    const bound=Math.max(0,(targetLane.width-spec.width)/2-.18);
    offset=clamp(nextOffset,-bound,bound);
    targetLane.at(s,offset,this.candidate);
    const baseAngle=this.candidate.angle;
    const forward=travel>1e-5?Math.atan2(this.candidate.x-v.pose.x,this.candidate.z-v.pose.z):v.pose.angle;
    // Heading follows the smooth road tangent, with a small yaw while moving laterally.
    this.candidate.angle=baseAngle+clamp(angleDelta(forward-baseAngle),-.2,.2);
    const moved=travel>1e-7&&this.safe(v,this.candidate);
    if(moved){
      if(next?.type==='junction'&&enter&&remaining-travel<=spec.length/2+.5)this.reserve(v,next,offset);
      if(lane.type==='junction'&&targetLane.type!=='junction')v.tailClearance=JUNCTION_EXIT_GUARD;
      if(v.tailClearance!==undefined){v.tailClearance-=travel;if(v.tailClearance<=0){v.reservation=undefined;v.reservationOffset=undefined;v.tailClearance=undefined;}}
      v.pose.x=this.candidate.x;v.pose.y=this.candidate.y;v.pose.z=this.candidate.z;v.pose.angle=this.candidate.angle;
      v.leg=leg;v.s=s;v.offset=offset;v.speed=speed;v.velocity=travel/dt;v.travelled=(v.travelled??0)+travel;
      if(!this.nextLane(v)&&s>=v.trip!.legs[leg].end-.1){v.arrived=true;sim.completed++;v.reservation=undefined;}
    }else{v.speed=0;v.velocity=0;if(travel>.001){v.state='following';v.reason='Chờ đủ khoảng trống cho thân xe';}}
    const cause=moved?'none':travel>1e-7?'body-collision':!next&&remaining<=.1?'route-end':
      v.state==='red-light'||v.state==='yielding'||v.state==='stop-sign'||v.state==='exit-blocked'?v.state:desired<=.08?'corridor':'none';
    v.stopCause=STOP_CAUSES.indexOf(cause);
    v.acceleration=(v.speed-oldSpeed)/dt;v.braking=v.acceleration<-.5||v.speed<.1&&v.state!=='driving';
    v.steering=moved?clamp(Math.atan((v.kind==='truck'?3.7:v.kind==='car'?2.6:1.35)*angleDelta(v.pose.angle-oldAngle)/Math.max(.01,travel)),-.6,.6):v.steering??0;
    v.waiting=v.speed<.15?(v.waiting??0)+dt:0;
    const c=this.connector(v);v.indicator=Math.abs((v.targetOffset??0)-(v.offset??0))>.25?((v.targetOffset??0)>(v.offset??0)?1:-1):c?.turn==='left'?-1:c?.turn==='right'?1:0;
  }
  step(sim:Simulation,dt:number){
    const begin=performance.now();this.metrics.decisions=0;this.metrics.bodyChecks=0;this.metrics.spawnAttempts=0;this.metrics.junctionChecks=0;this.junctionReservations.beginStep();
    this.grid.build(sim.vehicles);this.spawn(sim,dt);this.prepare(sim);
    for(const v of sim.vehicles)if(v.trip&&!v.arrived)this.move(v,sim,dt);
    let write=0,occupants=0;
    for(let i=0;i<sim.vehicles.length;i++)if(!sim.vehicles[i].arrived){const v=sim.vehicles[i];sim.vehicles[write++]=v;if(v.trip&&this.lane(v).type==='junction')occupants++;}
    sim.vehicles.length=write;
    this.metrics.junctionPairs=this.junctionReservations.queries;
    this.metrics.junctionCacheMisses=this.junctionReservations.cacheMisses;
    this.metrics.junctionProfiles=this.junctionReservations.profileCount;
    this.metrics.junctionPairCache=this.junctionReservations.pairCount;
    this.metrics.junctionOccupants=occupants;
    this.metrics.active=write;this.metrics.queued=Math.max(0,Math.round(sim.target)-write);this.metrics.stepMs=performance.now()-begin;
  }
}
