import { TrafficEngine } from './traffic-engine';
import type { Trip, TrafficState } from './traffic-network';
export type Point = { x: number; y: number; z: number };
export type DrivingSide = 'right' | 'left';
export type Road = { id: number; points: Point[]; width: number; oneWay: boolean; roundabout?: boolean; priority?: number; control?: 'none' | 'yield' | 'stop'; junctionMode?: 'priority' | 'zipper' | 'all-way-stop'; speedLimit?:number; noPassing?:boolean; bannedKinds?:VehicleKind[]; allowedTurns?:('straight'|'left'|'right')[] };
export type House = { id: number; x: number; z: number; kind: number; angle: number };
export type SignalColor = 'green' | 'yellow' | 'red';
export type SignalPhase = { duration:number; horizontal:SignalColor; vertical:SignalColor; turns?: 'all' | 'straight' | 'left' | 'right' };
export type Light = { x: number; z: number; offset: number; phases?:SignalPhase[] };
export type VehicleKind = 'bike' | 'car' | 'truck';
export const SPECS = {
  bike: { width: .8, length: 2, speed:11, accel:2.5, brake:4, emergencyBrake:21, headway:.85, lateralSpeed:.85, color: 0xf7c557 },
  car: { width: 1.8, length: 3.9, speed:12, accel:1.9, brake:3.5, emergencyBrake:21, headway:1.2, lateralSpeed:.6, color: 0xe8efeb },
  truck: { width: 2.3, length: 6.4, speed:8, accel:1.1, brake:3, emergencyBrake:15, headway:1.6, lateralSpeed:.35, color: 0x52a99c },
};
export const pt = (x: number, z: number, y = 0): Point => ({ x, y, z });
export const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const key = (p: Point) => `${Math.round(p.x * 10)},${Math.round(p.y * 10)},${Math.round(p.z * 10)}`;
export function project(p: Point, a: Point, b: Point) {
  const t = clamp(((p.x-a.x)*(b.x-a.x)+(p.z-a.z)*(b.z-a.z))/(dist(a,b)**2 || 1),0,1);
  const point = lerp(a,b,t); return { point, t, distance: dist(p,point) };
}
function cleanPoints<T extends Point>(points:T[]):T[] {
  const clean:T[]=[];for(const p of points)if(!clean.length||dist(clean.at(-1)!,p)>.001)clean.push(p);return clean;
}
export function sampled(points: Point[], spacing = 2): Point[] {
  points=cleanPoints(points);
  const out = [points[0]];
  for(let i=1;i<points.length;i++) { const n=Math.max(1,Math.ceil(dist(points[i-1],points[i])/spacing)); for(let j=1;j<=n;j++) out.push(lerp(points[i-1],points[i],j/n)); }
  return out;
}
export function curve(a: Point, control: Point, b: Point) {
  return Array.from({length:49},(_,i)=>{const t=i/48; return lerp(lerp(a,control,t),lerp(control,b,t),t);});
}
function crossing(a: Point,b: Point,c: Point,d: Point) {
  const den=(b.x-a.x)*(d.z-c.z)-(b.z-a.z)*(d.x-c.x); if(Math.abs(den)<.00001)return null;
  const t=((c.x-a.x)*(d.z-c.z)-(c.z-a.z)*(d.x-c.x))/den;
  const u=((c.x-a.x)*(b.z-a.z)-(c.z-a.z)*(b.x-a.x))/den;
  if(t < -.0001 || t > 1.0001 || u < -.0001 || u > 1.0001)return null;
  const p=lerp(a,b,clamp(t,0,1)), q=lerp(c,d,clamp(u,0,1));
  return Math.abs(p.y-q.y)<.6 ? {p,t:clamp(t,0,1),u:clamp(u,0,1)} : null;
}
export class World {
  drivingSide:DrivingSide='right';
  setDrivingSide(side:DrivingSide){
    if(side===this.drivingSide)return;
    for(const road of this.roads)if(road.roundabout)road.points.reverse();
    this.drivingSide=side;
  }
  roads: Road[]=[]; houses: House[]=[]; lights: Light[]=[]; nextId=1;
  addRoad(points: Point[], width=5, oneWay=false) {
    if(points.length<2 || points.slice(1).reduce((s,p,i)=>s+dist(p,points[i]),0)<2)return;
    const incoming: Road={id:this.nextId++,points:sampled(points),width,oneWay};
    const cuts=new Map<Road, {index:number; t:number; point:Point}[]>(); cuts.set(incoming,[]);
    for(const road of this.roads) {
      for(let i=1;i<incoming.points.length;i++) for(let j=1;j<road.points.length;j++) {
        const hit=crossing(incoming.points[i-1],incoming.points[i],road.points[j-1],road.points[j]);
        if(hit) { cuts.get(incoming)!.push({index:i-1,t:hit.t,point:hit.p}); if(!cuts.has(road))cuts.set(road,[]); cuts.get(road)!.push({index:j-1,t:hit.u,point:hit.p}); }
      }
    }
    this.roads.push(incoming);
    for(const [road,raw] of cuts) {
      const sorted=raw.sort((a,b)=>a.index+a.t-b.index-b.t).filter((c,i,all)=> (!i||dist(c.point,all[i-1].point)>.1) && dist(c.point,road.points[0])>.1 && dist(c.point,road.points.at(-1)!)>.1);
      if(!sorted.length)continue;
      const fragments:Point[][]=[]; let current:Point[]=[road.points[0]], cursor=1;
      for(const cut of sorted) { while(cursor<=cut.index)current.push(road.points[cursor++]); current.push(cut.point); if(dist(current[0],current.at(-1)!)>.1)fragments.push(current); current=[cut.point]; }
      current.push(...road.points.slice(cursor)); if(current.length>1)fragments.push(current);
      this.roads=this.roads.filter(r=>r!==road);
      fragments.forEach(points=>this.roads.push({...road,id:this.nextId++,points:cleanPoints(points)}));
    }
  }
  nearest(p:Point) {
    let bestRoad:Road|undefined,bestIndex=0,bestT=0,bestSquared=Infinity;
    for(const road of this.roads)for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],dx=b.x-a.x,dz=b.z-a.z;
      const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1);
      const x=p.x-a.x-dx*t,z=p.z-a.z-dz*t,squared=x*x+z*z;
      if(squared<bestSquared){bestSquared=squared;bestRoad=road;bestIndex=i-1;bestT=t;}
    }
    if(!bestRoad)return null;
    const point=lerp(bestRoad.points[bestIndex],bestRoad.points[bestIndex+1],bestT);
    return {road:bestRoad,index:bestIndex,t:bestT,point,distance:dist(p,point)};
  }
  snap(p:Point):Point { const q=this.nearest(p); return q&&q.distance<6 ? {...q.point} : pt(Math.round(p.x),Math.round(p.z)); }
  addHouse(p:Point,kind=0) {
    const q=this.nearest(p); if(!q||q.distance>26||q.distance<q.road.width*(q.road.oneWay?.5:1)+4)return false;
    if(this.houses.some(h=>Math.hypot(h.x-p.x,h.z-p.z)<9))return false;
    this.houses.push({id:this.nextId++,x:p.x,z:p.z,kind,angle:Math.atan2(q.point.x-p.x,q.point.z-p.z)});return true;
  }
  roundabout(center:Point,radius=12,width=5) {
    const angles:number[]=[0,Math.PI/2,Math.PI,Math.PI*1.5]; const retained:Road[]=[];
    for(const road of this.roads) {
      let current:Point[]=[];
      for(let i=0;i<road.points.length;i++) {
        const p=road.points[i], outside=dist(p,center)>=radius || p.y>1;
        if(i>0) {
          const prev=road.points[i-1], was=dist(prev,center)>=radius || prev.y>1;
          if(outside!==was) {
            let lo=0,hi=1; for(let j=0;j<20;j++){const t=(lo+hi)/2;if((dist(lerp(prev,p,t),center)>=radius)===was)lo=t;else hi=t;}
            const hit=lerp(prev,p,(lo+hi)/2); angles.push((Math.atan2(hit.z-center.z,hit.x-center.x)+Math.PI*2)%(Math.PI*2));
            if(was){current.push(hit);retained.push({...road,id:this.nextId++,points:current});current=[];}else current=[hit];
          }
        }
        if(outside)current.push(p);
      }
      if(current.length>1)retained.push({...road,id:this.nextId++,points:current});
    }
    this.roads=retained;
    angles.sort((a,b)=>a-b); const unique=angles.filter((a,i)=>i===0||a-angles[i-1]>.01);
    for(let i=0;i<unique.length;i++) {
      const start=unique[i],end=unique[(i+1)%unique.length]+(i===unique.length-1?Math.PI*2:0);
      const points=Array.from({length:Math.max(3,Math.ceil((end-start)*radius/1.5))},(_,j,)=>{const t=start+(end-start)*j/(Math.max(3,Math.ceil((end-start)*radius/1.5))-1);return pt(center.x+Math.cos(t)*radius,center.z+Math.sin(t)*radius);});
      if(this.drivingSide==='right')points.reverse();
      this.roads.push({id:this.nextId++,points,width,oneWay:true,roundabout:true});
    }
  }
  private restoreLegacyRoundabouts(){
    // Older saves stored roundabouts as unlabelled clockwise one-way arcs.
    const pending=new Set(this.roads.filter(r=>r.oneWay&&!r.roundabout));
    while(pending.size){
      const group:Road[]=[pending.values().next().value!];pending.delete(group[0]);
      const nodes=new Set([key(group[0].points[0]),key(group[0].points.at(-1)!)]);
      for(let i=0;i<group.length;i++)for(const road of pending){
        if(!nodes.has(key(road.points[0]))&&!nodes.has(key(road.points.at(-1)!)))continue;
        pending.delete(road);group.push(road);nodes.add(key(road.points[0]));nodes.add(key(road.points.at(-1)!));
      }
      if(group.length<3||[...nodes].some(n=>group.filter(r=>key(r.points[0])===n).length!==1||group.filter(r=>key(r.points.at(-1)!)===n).length!==1))continue;
      const points=group.flatMap(r=>r.points),xs=points.map(p=>p.x),zs=points.map(p=>p.z);
      const center=pt((Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2),radius=dist(center,points[0]);
      if(radius<4||points.some(p=>Math.abs(dist(center,p)-radius)>.1))continue;
      for(const road of group){
        road.roundabout=true;
        const turn=road.points.slice(1).reduce((sum,p,i)=>sum+(road.points[i].x-center.x)*(p.z-center.z)-(p.x-center.x)*(road.points[i].z-center.z),0);
        if(turn>0)road.points.reverse();
      }
    }
  }
  serialize(){return JSON.stringify({version:1,drivingSide:this.drivingSide,roads:this.roads,houses:this.houses,lights:this.lights,nextId:this.nextId});}
  restore(json:string){const v=JSON.parse(json);if(v.version!==1||!Array.isArray(v.roads)||!Array.isArray(v.houses))throw Error('Bản lưu không hợp lệ');this.drivingSide=v.drivingSide==='left'?'left':'right';this.roads=v.roads.map((r:Road)=>({...r,points:cleanPoints(r.points)}));this.houses=v.houses;this.lights=v.lights??[];this.nextId=v.nextId;if(v.drivingSide===undefined)this.restoreLegacyRoundabouts();}
}

export type Pose=Point&{angle:number};
/** Optional trip fields also allow static render fixtures. Distances are metres, time seconds. */
export type Vehicle = {
  id:number; kind:VehicleKind; pose:Pose; speed:number;
  inGarage?:boolean; arrived?:boolean; velocity?:number; acceleration?:number;
  /** Pairs of target ID and AI decision flags, recorded by the traffic engine. */
  aiAwareness?:number[]; stopCause?:number; commandedSpeed?:number;
  steering?:number; indicator?:-1|0|1; braking?:boolean;
  trip?:Trip; leg?:number; s?:number; offset?:number; targetOffset?:number;
  state?:TrafficState; reason?:string; blockerId?:number; waiting?:number;
  stopTime?:number; stoppedAt?:number; approachTime?:number; approachLane?:number;
  decisionAt?:number; desiredSpeed?:number; targetSpeed?:number; travelled?:number;
  reservationOffset?:number; junctionRetryAt?:number; passingId?:number; reservation?:number; tailClearance?:number; lateralVelocity?:number;
};

export function protectedSignalPhases():SignalPhase[]{
  const phases:SignalPhase[]=[];
  for(const vertical of [false,true])for(const turns of ['straight','left','right'] as const){
    phases.push({duration:turns==='straight'?7:4,horizontal:vertical?'red':'green',vertical:vertical?'green':'red',turns},
      {duration:2,horizontal:vertical?'red':'yellow',vertical:vertical?'yellow':'red',turns},
      {duration:1,horizontal:'red',vertical:'red'});
  }
  return phases;
}
export function signalState(time:number,light:Light,vertical:boolean,turn:'straight'|'left'|'right'='straight'):SignalColor {
  const phases=light.phases??[
    {duration:1,horizontal:'red',vertical:'red'}, {duration:7,horizontal:'green',vertical:'red'},
    {duration:3,horizontal:'yellow',vertical:'red'}, {duration:2,horizontal:'red',vertical:'red'},
    {duration:7,horizontal:'red',vertical:'green'}, {duration:3,horizontal:'red',vertical:'yellow'},
    {duration:1,horizontal:'red',vertical:'red'},
  ] satisfies SignalPhase[];
  const total=phases.reduce((n,p)=>n+Math.max(0,p.duration),0);if(!total)return 'red';
  let phase=((time+light.offset)%total+total)%total;
  for(const p of phases){if(phase<p.duration)return p.turns&&p.turns!=='all'&&p.turns!==turn?'red':(vertical?p.vertical:p.horizontal);phase-=Math.max(0,p.duration);}
  return 'red';
}
/** Fixed 30 Hz traffic with slower, staggered tactical decisions. */
export class Simulation {
  readonly integrationStep=1/30;
  vehicles:Vehicle[]=[];
  time=0; completed=0; nextId=1; target=50; paused=false;
  types:Record<VehicleKind,boolean>={bike:true,car:true,truck:true};
  engine:TrafficEngine;
  seed:number; spawnCredit=0;
  constructor(public world:World,seed=42){this.seed=seed>>>0;this.engine=new TrafficEngine(world);}
  random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
  reset(){this.vehicles=[];this.time=0;this.completed=0;this.nextId=1;this.spawnCredit=0;this.seed=42;this.engine=new TrafficEngine(this.world);}
  snapshot(){
    return {time:this.time,completed:this.completed,nextId:this.nextId,target:this.target,seed:this.seed,spawnCredit:this.spawnCredit,
      types:{...this.types},vehicles:this.vehicles.map(({trip,...state})=>({...structuredClone(state),trip}))};
  }
  restore(snapshot:ReturnType<Simulation['snapshot']>){
    this.time=snapshot.time;this.completed=snapshot.completed;this.nextId=snapshot.nextId;
    this.seed=snapshot.seed;this.spawnCredit=snapshot.spawnCredit;
    this.target=snapshot.target;this.types={...snapshot.types};
    this.vehicles=snapshot.vehicles.map(({trip,...state})=>{
      const copy=structuredClone(state);
      if(!trip)return {...copy,trip};
      // Recreate the hot-loop layout after worker transfer or rewind. Object
      // spread over many optional fields otherwise creates slow dictionary shapes.
      return Object.assign(this.engine.createVehicle(state.id,state.kind,trip),copy);
    });
    this.engine.clearTransient();
  }
  step(dt=1/30){
    if(this.paused||!Number.isFinite(dt)||dt<=0)return;
    const count=Math.ceil(dt/this.integrationStep),slice=dt/count;
    for(let i=0;i<count;i++){this.time+=slice;this.engine.step(this,slice);}
  }
}
export function demoWorld(){
  const w=new World();
  w.addRoad([pt(-70,-40),pt(66,-40)],5);w.addRoad([pt(-70,40),pt(66,40)],5);
  w.addRoad([pt(-70,-40),pt(-70,40)],5);w.addRoad([pt(66,-40),pt(66,40)],5);
  w.addRoad([pt(-70,0),pt(66,0)],5);w.addRoad([pt(-16,-40),pt(-16,40)],5);
  w.addRoad([pt(-45,-40),pt(-45,0)],4);
  w.roundabout(pt(-16,0),11,5);
  // Elevate the two river crossings; ground-level connections remain at the banks.
  for(const r of [...w.roads]){
    if(r.points.every(p=>Math.abs(p.z)<.1||Math.abs(p.z+40)<.1||Math.abs(p.z-40)<.1)&&Math.min(...r.points.map(p=>p.x))<18&&Math.max(...r.points.map(p=>p.x))>38){r.points=r.points.map(p=>({...p,y:p.x>9&&p.x<49?Math.sin((p.x-9)/40*Math.PI)*5.2:0}));}
  }
  w.addRoad(curve(pt(66,40),pt(92,67),pt(35,65)),4);
  [[-59,-53],[-42,-53],[-22,-53],[-4,-53],[12,-53],[55,-53],[79,-28],[79,-7],[79,16],[54,13],[51,28],[11,28],[-3,27],[-30,27],[-48,27],[-57,53],[-37,53],[-15,53],[7,53],[54,53],[-58,-25],[-57,-12],[-32,-27],[-3,-25],[11,-26],[-82,-21],[-82,9],[-82,29]].forEach(([x,z],i)=>w.addHouse(pt(x,z),i%4));
  w.lights=[{x:-45,z:-40,offset:0},{x:66,z:0,offset:5}];return w;
}
