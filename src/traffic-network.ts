import { SPECS, dist, lerp, project, type House, type Point, type Pose, type Road, type VehicleKind, type World } from './simulation';

const nodeKey=(p:Point)=>`${Math.round(p.x*10)},${Math.round(p.y*10)},${Math.round(p.z*10)}`;
export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export const angleDelta=(a:number)=>{
  if(a>=-Math.PI&&a<=Math.PI)return a;
  const wrapped=a%(Math.PI*2);return wrapped>Math.PI?wrapped-Math.PI*2:wrapped< -Math.PI?wrapped+Math.PI*2:wrapped;
};
export type LaneType='road'|'junction'|'departure'|'arrival';
export type TripLeg={lane:number;start:number;end:number};
export type Trip={from:number;to:number;legs:TripLeg[];distance:number};
export type TrafficState='driving'|'following'|'passing'|'red-light'|'yielding'|'stop-sign'|'exit-blocked'|'arriving';
export const TRAFFIC_LABELS:Record<TrafficState,string>={driving:'Đang đi',following:'Giữ khoảng cách',passing:'Đi qua khoảng trống', 'red-light':'Chờ đèn',yielding:'Nhường đường','stop-sign':'Dừng theo biển','exit-blocked':'Chờ phía ra thông thoáng',arriving:'Về nhà'};

/** Immutable, sampled once; all vehicles share geometry and route legs. */
export class TrafficLane {
  id=0; next:number[]=[]; previous:number[]=[];
  junction=-1; incoming=-1; outgoing=-1; turn:'left'|'right'|'straight'='straight';
  startPose:Pose;endPose:Pose;
  light?:World['lights'][number]; vertical=false;
  control:NonNullable<Road['control']>='none'; priority=0; mode:NonNullable<Road['junctionMode']>='priority';
  circulating=false; enteringRoundabout=false;
  points:Point[]; lengths:Float64Array; total=0; speed=12; curvature=0;
  constructor(public type:LaneType,raw:Point[],public width:number,public road?:Road){
    this.points=[raw[0]];
    for(let i=1;i<raw.length;i++){
      const n=Math.max(1,Math.ceil(dist(raw[i-1],raw[i])));
      for(let j=1;j<=n;j++){const p=lerp(raw[i-1],raw[i],j/n);if(dist(p,this.points.at(-1)!)>.0001)this.points.push(p);}
    }
    this.lengths=new Float64Array(this.points.length);
    for(let i=1;i<this.points.length;i++)this.lengths[i]=this.lengths[i-1]+dist(this.points[i-1],this.points[i]);
    this.total=this.lengths.at(-1)!;
    for(let i=1;i<this.points.length-1;i++){
      const a=this.points[i-1],b=this.points[i],c=this.points[i+1];
      this.curvature=Math.max(this.curvature,Math.abs(angleDelta(Math.atan2(c.x-b.x,c.z-b.z)-Math.atan2(b.x-a.x,b.z-a.z)))/Math.max(.2,(dist(a,b)+dist(b,c))/2));
    }
    this.startPose=this.at(0);this.endPose=this.at(this.total);
    this.speed=type==='road'?road?.roundabout?5.5:12:type==='junction'?Math.min(8,Math.sqrt(1.6/Math.max(.025,this.curvature))):2.5;
  }
  at(s:number,offset=0,out:Pose={x:0,y:0,z:0,angle:0}):Pose{
    s=clamp(s,0,this.total);let lo=0,hi=this.points.length-1;
    while(lo+1<hi){const m=(lo+hi)>>1;if(this.lengths[m]<=s)lo=m;else hi=m;}
    const a=this.points[lo],b=this.points[hi],t=(s-this.lengths[lo])/(this.lengths[hi]-this.lengths[lo]||1);
    const angle=Math.atan2(b.x-a.x,b.z-a.z);
    out.x=a.x+(b.x-a.x)*t+Math.cos(angle)*offset;
    out.z=a.z+(b.z-a.z)*t-Math.sin(angle)*offset;
    out.y=a.y+(b.y-a.y)*t;out.angle=angle;return out;
  }
  locate(p:Point){
    let best=Infinity,s=0;
    for(let i=1;i<this.points.length;i++){
      const q=project(p,this.points[i-1],this.points[i]);
      if(q.distance<best){best=q.distance;s=this.lengths[i-1]+(this.lengths[i]-this.lengths[i-1])*q.t;}
    }
    return {s,distance:best};
  }
}
function bezier(a:Pose,b:Pose,handle=Math.min(12,dist(a,b)*.55)):Point[]{
  const c={x:a.x+Math.sin(a.angle)*handle,y:a.y,z:a.z+Math.cos(a.angle)*handle};
  const d={x:b.x-Math.sin(b.angle)*handle,y:b.y,z:b.z-Math.cos(b.angle)*handle};
  return Array.from({length:25},(_,i)=>{const t=i/24,u=1-t;return {x:u*u*u*a.x+3*u*u*t*c.x+3*u*t*t*d.x+t*t*t*b.x,y:a.y+(b.y-a.y)*t,z:u*u*u*a.z+3*u*u*t*c.z+3*u*t*t*d.z+t*t*t*b.z};});
}
function trim(points:Point[],start:number,end:number){
  const lane=new TrafficLane('road',points,1),out=[lane.at(start)];
  for(let i=1;i<lane.points.length-1;i++)if(lane.lengths[i]>start&&lane.lengths[i]<lane.total-end)out.push({...lane.points[i],angle:0});
  out.push(lane.at(lane.total-end));return out;
}
class MinHeap {
  items:{id:number;cost:number}[]=[];
  push(id:number,cost:number){let i=this.items.length;this.items.push({id,cost});while(i){const p=(i-1)>>1;if(this.items[p].cost<=cost)break;this.items[i]=this.items[p];i=p;}this.items[i]={id,cost};}
  pop(){const root=this.items[0],last=this.items.pop()!;if(this.items.length){let i=0;while(i*2+1<this.items.length){let c=i*2+1;if(c+1<this.items.length&&this.items[c+1].cost<this.items[c].cost)c++;if(this.items[c].cost>=last.cost)break;this.items[i]=this.items[c];i=c;}this.items[i]=last;}return root;}
}
export type HomeAccess={house:House;lane:number;s:number;departure:number;arrival:number};
export class TrafficNetwork {
  lanes:TrafficLane[]=[]; homes:HomeAccess[]=[];
  junctions:{center:Point;connectors:number[]}[]=[];
  private coarseConflicts=new Map<string,boolean>();
  private trees=new Map<string,{cost:Float64Array;next:Int32Array}>();
  private trips=new Map<string,Trip>();
  constructor(public world:World){this.compile();}
  private add(lane:TrafficLane){lane.id=this.lanes.length;this.lanes.push(lane);return lane;}
  private link(a:TrafficLane,b:TrafficLane){a.next.push(b.id);b.previous.push(a.id);}
  private compile(){
    const nodes=new Map<string,{roads:Road[];incoming:TrafficLane[];outgoing:TrafficLane[];center:Point}>();
    for(const r of this.world.roads)for(const p of [r.points[0],r.points.at(-1)!]){const k=nodeKey(p),n=nodes.get(k)??{roads:[],incoming:[],outgoing:[],center:p};n.roads.push(r);nodes.set(k,n);}
    for(const r of this.world.roads)for(const reverse of r.oneWay?[false]:[false,true]){
      const points=reverse?[...r.points].reverse():r.points;
      const start=nodes.get(nodeKey(points[0]))!,end=nodes.get(nodeKey(points.at(-1)!))!;
      const length=points.slice(1).reduce((n,p,i)=>n+dist(points[i],p),0);
      const radius=(n:typeof start)=>n.roads.length>2?Math.min(length*.24,Math.max(...n.roads.map(r=>r.width))+1.5):Math.min(length*.15,2);
      const shifted=points.map((p,i)=>{
        const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],d=dist(a,b)||1;
        const shift=r.oneWay?0:r.width/2*(this.world.drivingSide==='right'?1:-1);
        return {...p,x:p.x+(b.z-a.z)/d*shift,z:p.z-(b.x-a.x)/d*shift};
      });
      const lane=this.add(new TrafficLane('road',trim(shifted,radius(start),radius(end)),r.width,r));
      lane.circulating=!!r.roundabout;
      start.outgoing.push(lane);end.incoming.push(lane);
    }
    for(const node of nodes.values()){
      const junction=this.junctions.length,connectors:number[]=[];
      this.junctions.push({center:node.center,connectors});
      for(const incoming of node.incoming)for(const outgoing of node.outgoing){
        if(incoming.road===outgoing.road&&node.roads.length>1)continue;
        const a=incoming.at(incoming.total),b=outgoing.at(0);
        const delta=angleDelta(b.angle-a.angle),turn=Math.abs(delta)<.5?'straight':delta>0?'right':'left';
        if(incoming.road?.allowedTurns&&!incoming.road.allowedTurns.includes(turn))continue;
        const c=this.add(new TrafficLane('junction',bezier(a,b),Math.min(incoming.width,outgoing.width)));
        Object.assign(c,{junction,incoming:incoming.id,outgoing:outgoing.id,turn,vertical:Math.abs(Math.cos(a.angle))>Math.abs(Math.sin(a.angle)),
          light:node.center.y<1?this.world.lights.find(l=>Math.hypot(l.x-node.center.x,l.z-node.center.z)<2):undefined,
          priority:incoming.road?.priority??0,control:incoming.road?.control??'none',mode:incoming.road?.junctionMode??'priority',
          circulating:incoming.circulating,enteringRoundabout:!incoming.circulating&&outgoing.circulating});
        if(node.roads.some(r=>r.junctionMode==='all-way-stop')){c.control='stop';c.mode='all-way-stop';}
        this.link(incoming,c);this.link(c,outgoing);connectors.push(c.id);
      }
    }
    const roads=this.lanes.filter(l=>l.type==='road');
    for(const house of this.world.houses){
      const q=this.world.nearest({x:house.x,y:0,z:house.z});if(!q)continue;
      const choices=roads.filter(l=>l.road===q.road).map(l=>({lane:l,q:l.locate({x:house.x,y:0,z:house.z})})).sort((a,b)=>a.q.distance-b.q.distance);
      const access=choices[0];if(!access)continue;
      const lane=access.lane,s=clamp(access.q.s,Math.min(4,lane.total/3),Math.max(lane.total/3,lane.total-4)),p=lane.at(s);
      const door={x:house.x+Math.sin(house.angle)*4,y:0,z:house.z+Math.cos(house.angle)*4,angle:house.angle};
      const departure=this.add(new TrafficLane('departure',bezier(door,p),Math.min(3.4,lane.width)));
      const arrival=this.add(new TrafficLane('arrival',bezier(p,{...door,angle:house.angle+Math.PI}),Math.min(3.4,lane.width)));
      this.homes.push({house,lane:lane.id,s,departure:departure.id,arrival:arrival.id});
    }
  }
  /** Legacy corridor broad phase, retained lazily for reference benchmarks and
   * topology tests. Live admissions use the body/time atlas instead. */
  conflicts(a:number,b:number){
    if(a===b)return false;const x=this.lanes[a],y=this.lanes[b];if(x.junction!==y.junction)return false;
    const key=a<b?`${a}/${b}`:`${b}/${a}`,cached=this.coarseConflicts.get(key);if(cached!==undefined)return cached;
    let conflict=x.incoming===y.incoming||x.outgoing===y.outgoing;const gap=(x.width+y.width)/2+.3;
    for(let i=0;!conflict&&i<x.points.length;i+=2)for(let j=0;j<y.points.length;j+=2)if(dist(x.points[i],y.points[j])<gap){conflict=true;break;}
    this.coarseConflicts.set(key,conflict);return conflict;
  }
  permits(lane:TrafficLane,kind:VehicleKind){return lane.width>=SPECS[kind].width+.3&&!lane.road?.bannedKinds?.includes(kind);}
  private tree(destination:number,kind:VehicleKind){
    const key=`${destination}:${kind}`;let tree=this.trees.get(key);if(tree)return tree;
    const cost=new Float64Array(this.lanes.length).fill(Infinity),next=new Int32Array(this.lanes.length).fill(-1),heap=new MinHeap();
    cost[destination]=0;heap.push(destination,0);
    while(heap.items.length){const current=heap.pop();if(current.cost!==cost[current.id])continue;
      const lane=this.lanes[current.id];if(!this.permits(lane,kind))continue;
      const edge=lane.total/Math.min(lane.speed,SPECS[kind].speed);
      for(const previous of lane.previous){if(!this.permits(this.lanes[previous],kind))continue;const c=current.cost+edge;if(c<cost[previous]){cost[previous]=c;next[previous]=current.id;heap.push(previous,c);}}
    }
    tree={cost,next};if(this.trees.size>=256)this.trees.delete(this.trees.keys().next().value!);this.trees.set(key,tree);return tree;
  }
  plan(from:number,to:number,kind:VehicleKind):Trip|null{
    if(from===to)return null;const key=`${from}:${to}:${kind}`,cached=this.trips.get(key);if(cached)return cached;
    const a=this.homes[from],b=this.homes[to];if(!a||!b||!this.permits(this.lanes[a.lane],kind)||!this.permits(this.lanes[b.lane],kind))return null;
    const tree=this.tree(b.lane,kind),legs:TripLeg[]=[{lane:a.departure,start:0,end:this.lanes[a.departure].total}];
    let lane=a.lane,start=a.s,guard=0;
    if(lane===b.lane&&a.s>=b.s){
      legs.push({lane,start,end:this.lanes[lane].total});
      const next=this.lanes[lane].next.reduce((best,id)=>tree.cost[id]< (best<0?Infinity:tree.cost[best])?id:best,-1);
      if(next<0)return null;lane=next;start=0;
    }
    while(guard++<=this.lanes.length){
      if(lane===b.lane){legs.push({lane,start,end:b.s});break;}
      if(tree.next[lane]<0)return null;
      legs.push({lane,start,end:this.lanes[lane].total});lane=tree.next[lane];start=0;
    }
    if(guard>this.lanes.length)return null;
    legs.push({lane:b.arrival,start:0,end:this.lanes[b.arrival].total});
    const trip={from:a.house.id,to:b.house.id,legs,distance:legs.reduce((n,l)=>n+l.end-l.start,0)};
    if(this.trips.size>=2048)this.trips.delete(this.trips.keys().next().value!);
    this.trips.set(key,trip);return trip;
  }
}
