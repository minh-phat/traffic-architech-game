import { SPECS, type Point, type Vehicle } from './simulation';
import { pointInObservationSector, type ObservationProfiles } from './vehicle-observation';
import { vehicleObservationPose, vehicleObservationSamples } from './vehicle-perception';
import type { VehicleObservations } from './vehicle-perception';
import { SpatialGrid } from './spatial-grid';

type Corridor = { points:Point[]; radius:number; minX:number; maxX:number; minZ:number; maxZ:number };
const spacing=3;
function corridor(v:Vehicle,range:number):Corridor {
  const points:Point[]=[v.pose];
  const end=Math.min(v.route.total,v.s+range);
  const elevation=v.pose.y-v.route.position(v.s).y;
  const position=(s:number)=>{const p=v.route.position(s);return {...p,y:p.y+elevation};};
  for(let s=v.s+spacing;s<end;s+=spacing)points.push(position(s));
  points.push(position(end));
  // Cover both current and requested lateral positions, including steering transitions.
  const radius=SPECS[v.kind].width/2+Math.max(Math.abs(v.offset),Math.abs(v.targetOffset))+.5;
  return {points,radius,minX:Math.min(...points.map(p=>p.x))-radius,maxX:Math.max(...points.map(p=>p.x))+radius,
    minZ:Math.min(...points.map(p=>p.z))-radius,maxZ:Math.max(...points.map(p=>p.z))+radius};
}
function pointNear(p:Point,a:Point,b:Point,radius:number){
  const dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  return Math.abs(p.y-(a.y+(b.y-a.y)*t))<=2.5
    &&(p.x-a.x-dx*t)**2+(p.z-a.z-dz*t)**2<=radius*radius;
}
function intersects(a:Corridor,b:Corridor){
  if(a.maxX<b.minX||b.maxX<a.minX||a.maxZ<b.minZ||b.maxZ<a.minZ)return false;
  const radius=a.radius+b.radius+spacing/2;
  // Sampled corridors are conservative broad phase; time-based prediction and
  // continuous body sweeps remain responsible for deciding whether to stop.
  for(const p of a.points)for(let i=1;i<b.points.length;i++)if(pointNear(p,b.points[i-1],b.points[i],radius))return true;
  for(const p of b.points)for(let i=1;i<a.points.length;i++)if(pointNear(p,a.points[i-1],a.points[i],radius))return true;
  return false;
}

/** Data-only awareness: no scene synchronization, mesh sampling or raycasting.
 * Nearby bodies cover overtaking/reverse manoeuvres; future route corridors
 * cover bends and crossing approaches, even when hidden by scenery. */
export function trafficAwareness(vehicles:Vehicle[],profiles:ObservationProfiles,observers?:ReadonlySet<number>,sharedGrid?:SpatialGrid<Vehicle>):Map<number,VehicleObservations>{
  const active=vehicles.filter(v=>!v.arrived&&!v.inGarage),grid=sharedGrid??new SpatialGrid<Vehicle>();
  const corridors=new Map<number,Corridor>(),result=new Map<number,VehicleObservations>();
  if(!sharedGrid)for(const v of active)grid.insert(v,v.pose.x,v.pose.z);
  const crossings=new Map<string,boolean>();
  const getCorridor=(v:Vehicle)=>{let value=corridors.get(v.id);if(!value){value=corridor(v,Math.max(profiles[v.kind].front.range,Math.abs(v.velocity??v.speed)*3+SPECS[v.kind].length));corridors.set(v.id,value);}return value;};
  const samples=new Map<number,ReturnType<typeof vehicleObservationSamples>>();
  for(const v of active){
    if(observers&&!observers.has(v.id))continue;
    const eye=vehicleObservationPose(v);
    const profile=profiles[v.kind],seen:VehicleObservations={front:[],rear:[]},own=getCorridor(v);
    for(const other of grid.query(v.pose.x,v.pose.z,Math.max(profile.front.range,profile.rear.range)+7)){
      if(other===v)continue;
      const dx=other.pose.x-v.pose.x,dz=other.pose.z-v.pose.z,distance=Math.hypot(dx,dz);
      const body=SPECS[other.kind],reach=Math.hypot(body.length/2,body.width/2,2.5);
      if(Math.hypot(dx,other.pose.y-eye.y,dz)>Math.max(profile.front.range,profile.rear.range)+reach)continue;
      const local=Math.abs(v.pose.y-other.pose.y)<=2.5&&distance<=(SPECS[v.kind].length+body.length)/2+4;
      let crossing=false;
      if(!local){
        const key=v.id<other.id?`${v.id}:${other.id}`:`${other.id}:${v.id}`;
        const cached=crossings.get(key);
        crossing=cached??intersects(own,getCorridor(other));
        if(cached===undefined)crossings.set(key,crossing);
      }
      if(Math.abs(v.pose.y-other.pose.y)>2.5&&!crossing)continue;
      const relevant=local||crossing;
      // Adjacent traffic must remain available to the steering search: a clear
      // current corridor does not imply a safe detour into a neighbouring one.
      const entry={id:other.id,kind:other.kind,distance:Math.hypot(dx,other.pose.y-eye.y,dz),sampleIndex:0,relation:relevant?'corridor' as const:'adjacent' as const};
      let points=samples.get(other.id);if(!points){points=vehicleObservationSamples(other);samples.set(other.id,points);}
      const front=points.findIndex(p=>pointInObservationSector(eye,p,profile.front));
      const rear=points.findIndex(p=>pointInObservationSector(eye,p,profile.rear,true));
      if(front>=0)seen.front.push({...entry,sampleIndex:front});
      if(rear>=0)seen.rear.push({...entry,sampleIndex:rear});
    }
    for(const list of [seen.front,seen.rear])list.sort((a,b)=>a.distance-b.distance||a.id-b.id);
    result.set(v.id,seen);
  }
  return result;
}
