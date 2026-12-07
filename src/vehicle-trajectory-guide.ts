import * as THREE from 'three';
import { SPECS, type Simulation, type Vehicle } from './simulation';
import { vehicleDiagnostics, type VehicleDiagnostics } from './vehicle-diagnostics';

/** One selected vehicle, bounded geometry, persistent GPU buffers, at most 10 Hz. */
export class VehicleTrajectoryGuide {
  group=new THREE.Group();
  diagnostics:VehicleDiagnostics|null=null;
  private route=this.lines(0x007dbe,256);
  private reserved=this.lines(0xe39a22,256);
  private footprints=this.lines(0x007dbe,256);
  private marker=new THREE.Mesh(new THREE.RingGeometry(.75,1,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xe34b40,depthWrite:false,toneMapped:false,side:THREE.DoubleSide}));
  private updatedAt=-Infinity;
  private time=-Infinity;
  private network:Simulation['engine']['network']|null=null;
  updates=0;
  constructor(){
    this.group.name='vehicle-trajectory';this.group.visible=false;
    this.marker.name='trajectory-blocker';this.marker.renderOrder=7;
    this.group.add(this.route,this.reserved,this.footprints,this.marker);
  }
  private lines(color:number,capacity:number){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0,0);
    const line=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,depthWrite:false,toneMapped:false}));
    line.frustumCulled=false;line.renderOrder=6;return line;
  }
  private write(line:THREE.LineSegments,values:number[]){
    const attribute=line.geometry.getAttribute('position') as THREE.BufferAttribute;
    (attribute.array as Float32Array).set(values);attribute.needsUpdate=true;
    line.geometry.setDrawRange(0,values.length/3);
  }
  update(sim:Simulation,selected?:Vehicle,now=performance.now()){
    if(!selected){this.group.visible=false;this.diagnostics=null;return;}
    if(selected.id===this.diagnostics?.vehicleId&&this.network===sim.engine.network&&sim.time>=this.time&&now>=this.updatedAt&&now-this.updatedAt<100)return;
    this.updatedAt=now;this.time=sim.time;this.network=sim.engine.network;this.updates++;
    const data=this.diagnostics=vehicleDiagnostics(sim,selected),points=data.trajectory.points;
    const route:number[]=[],reserved:number[]=[],frames:number[]=[];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],list=b.reserved?reserved:route;
      list.push(a.x,a.y+.26,a.z,b.x,b.y+.26,b.z);
    }
    // Body footprints every six metres clarify why a truck cannot fit a gap.
    const spec=SPECS[selected.kind];
    for(let i=6;i<points.length;i+=6){
      const p=points[i],c=Math.cos(p.angle),s=Math.sin(p.angle);
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>[p.x+c*x*spec.width/2+s*z*spec.length/2,p.y+.28,p.z-s*x*spec.width/2+c*z*spec.length/2]);
      for(let j=0;j<4;j++)frames.push(...corners[j],...corners[(j+1)%4]);
    }
    this.write(this.route,route);this.write(this.reserved,reserved);this.write(this.footprints,frames);
    this.marker.visible=!!data.blocker;
    if(data.blocker){const p=data.blocker.pose;this.marker.position.set(p.x,p.y+.32,p.z);}
    this.group.visible=points.length>1;
  }
}
