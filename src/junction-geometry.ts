import type { Point, Road, World } from './simulation';

type Arm = { road: Road; atStart: boolean; dx: number; dz: number; length: number; width: number };
export type JunctionCorner = {
  center: Point; polygon: Point[]; arc: Point[];
  a: Arm; b: Arm; trimA: number; trimB: number;
};
const cross = (ax:number,az:number,bx:number,bz:number) => ax*bz-az*bx;

/** Concave curb fillets between adjacent arms, shared by rendering and driving. */
export function junctionCorners(world: Pick<World, 'roads'>): JunctionCorner[] {
  const nodes = new Map<string, { center: Point; arms: Arm[] }>();
  for (const road of world.roads) for (const atStart of [true, false]) {
    const points = atStart ? road.points : [...road.points].reverse();
    const center = points[0], next = points.find(p => Math.hypot(p.x-center.x,p.z-center.z) > .5);
    if (!next) continue;
    const dx=next.x-center.x,dz=next.z-center.z,d=Math.hypot(dx,dz);
    const key=[center.x,center.y,center.z].map(v=>Math.round(v*10)).join(',');
    const node=nodes.get(key)??{center,arms:[]};
    node.arms.push({road,atStart,dx:dx/d,dz:dz/d,width:road.width*(road.oneWay?.5:1),
      length:points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0)});
    nodes.set(key,node);
  }
  const corners:JunctionCorner[]=[];
  for (const {center,arms} of nodes.values()) {
    if(arms.length<2||arms.some(a=>a.road.roundabout))continue;
    arms.sort((a,b)=>Math.atan2(a.dz,a.dx)-Math.atan2(b.dz,b.dx));
    for(let i=0;i<arms.length;i++){
      const a=arms[i],b=arms[(i+1)%arms.length];
      const turn=(Math.atan2(b.dz,b.dx)-Math.atan2(a.dz,a.dx)+Math.PI*2)%(Math.PI*2);
      // Opposite arms have no corner; very acute slivers cannot hold a safe fillet.
      if(turn<.4||turn>Math.PI-.1)continue;
      const na={x:-a.dz,z:a.dx},nb={x:b.dz,z:-b.dx};
      const determinant=cross(na.x,na.z,nb.x,nb.z);
      const intersection=(wa:number,wb:number)=>({x:(wa*nb.z-na.z*wb)/determinant,z:(na.x*wb-wa*nb.x)/determinant});
      const c=intersection(a.width,b.width);
      const reach=Math.max(c.x*a.dx+c.z*a.dz,c.x*b.dx+c.z*b.dz);
      const radius=Math.min(4, (Math.min(a.length,b.length)*.45-reach)*Math.tan(turn/2));
      if(radius<.75)continue;
      const o=intersection(a.width+radius,b.width+radius);
      const start=Math.atan2(-na.z,-na.x),sweep=turn-Math.PI;
      const steps=Math.max(8,Math.ceil(Math.abs(sweep)*radius/.35));
      const arc=Array.from({length:steps+1},(_,j)=>({x:center.x+o.x+Math.cos(start+sweep*j/steps)*radius,
        y:center.y,z:center.z+o.z+Math.sin(start+sweep*j/steps)*radius}));
      const corner={x:center.x+c.x,y:center.y,z:center.z+c.z};
      corners.push({center,polygon:[corner,...arc],arc,a,b,
        trimA:(arc[0].x-center.x)*a.dx+(arc[0].z-center.z)*a.dz,
        trimB:(arc.at(-1)!.x-center.x)*b.dx+(arc.at(-1)!.z-center.z)*b.dz});
    }
  }
  return corners;
}

export function insideCorner(p:Point,corner:JunctionCorner){
  if(Math.abs(p.y-corner.center.y)>1)return false;
  let inside=false;
  const polygon=corner.polygon;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside;
  }
  return inside;
}

/** Distance from the added pavement to its actual curb; road seams are not curbs. */
export function cornerClearance(p:Point,corner:JunctionCorner){
  let distance=Infinity;
  for(let i=1;i<corner.arc.length;i++){
    const a=corner.arc[i-1],b=corner.arc[i],dx=b.x-a.x,dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
    distance=Math.min(distance,Math.hypot(p.x-a.x-dx*t,p.z-a.z-dz*t));
  }
  return distance;
}

export function trimPolyline(points:Point[],start:number,end:number){
  const total=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0);
  const result:Point[]=[];let walked=0;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],length=Math.hypot(b.x-a.x,b.z-a.z);
    const lo=Math.max(start,walked),hi=Math.min(total-end,walked+length);
    if(hi>lo&&length>0)for(const distance of [lo,hi]){
      const t=(distance-walked)/length;
      result.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
    }
    walked+=length;
  }
  return result;
}
