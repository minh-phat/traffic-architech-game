import * as THREE from 'three';
import type { VehicleInterpolation } from './vehicle-interpolation';
import { SPECS, type Vehicle, type VehicleKind } from './simulation';

/** Direct SoA-like instance writes: no per-vehicle Object3D, traversal, materials
 * or matrices. Detailed original models are created only for the selected car. */
export class FleetRenderer {
  readonly group=new THREE.Group();
  private capacity=0;
  private batches=new Map<VehicleKind,{body:THREE.InstancedMesh;cabin:THREE.InstancedMesh;count:number}>();
  private matrix=new THREE.Matrix4();
  private color=new THREE.Color();
  private poses=new Map<number,{x:number;y:number;z:number;angle:number;stamp:number}>();
  private stamp=0;
  update(vehicles:Vehicle[],alpha:number,selected:number|null,interpolation?:VehicleInterpolation){
    if(vehicles.length>this.capacity)this.resize(Math.max(128,2**Math.ceil(Math.log2(vehicles.length))));
    const stamp=++this.stamp;
    for(const b of this.batches.values())b.count=0;
    for(const v of vehicles){
      if(v.inGarage||v.arrived)continue;
      const b=this.batches.get(v.kind);if(!b)continue;
      let p=this.poses.get(v.id);
      if(!p){p={...v.pose,stamp};this.poses.set(v.id,p);}else{
        p.x+=(v.pose.x-p.x)*alpha;p.y+=(v.pose.y-p.y)*alpha;p.z+=(v.pose.z-p.z)*alpha;
        const delta=v.pose.angle-p.angle;p.angle+=Math.atan2(Math.sin(delta),Math.cos(delta))*alpha;p.stamp=stamp;
      }
      if(interpolation)Object.assign(p,interpolation.get(v));
      if(v.id===selected)continue;
      const spec=SPECS[v.kind],i=b.count++,sin=Math.sin(p.angle),cos=Math.cos(p.angle);
      const height=v.kind==='bike'?.65:v.kind==='truck'?1.6:.7;
      this.transform(p.x,p.y+.12+height/2+.3,p.z,sin,cos,spec.width*.94,height,spec.length*.97);
      b.body.setMatrixAt(i,this.matrix);b.body.userData.ids[i]=v.id;
      this.color.setHex(v.kind==='car'?[0xf2eee2,0xdf8b69,0x74a8ad,0xe4bc66,0x677e91][v.id%5]:spec.color);b.body.setColorAt(i,this.color);
      const cabHeight=v.kind==='bike'?.9:v.kind==='truck'?1.0:.65;
      const shift=v.kind==='truck'?spec.length*.3:0;
      this.transform(p.x+sin*shift,p.y+.12+height+.3+cabHeight/2,p.z+cos*shift,sin,cos,v.kind==='bike'?.45:spec.width*.8,cabHeight,v.kind==='bike'?.6:spec.length*.43);
      b.cabin.setMatrixAt(i,this.matrix);b.cabin.userData.ids[i]=v.id;
    }
    for(const [id,p] of this.poses)if(p.stamp!==stamp)this.poses.delete(id);
    for(const b of this.batches.values())for(const mesh of [b.body,b.cabin]){
      mesh.count=b.count;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  private transform(x:number,y:number,z:number,sin:number,cos:number,w:number,h:number,l:number){
    this.matrix.set(cos*w,0,sin*l,x,0,h,0,y,-sin*w,0,cos*l,z,0,0,0,1);
  }
  private resize(capacity:number){
    this.dispose();this.capacity=capacity;
    for(const kind of ['bike','car','truck'] as const){
      const create=(color:number)=>{
        const geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshLambertMaterial({color});
        const mesh=new THREE.InstancedMesh(geometry,material,capacity);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;mesh.userData.ids=[];this.group.add(mesh);return mesh;
      };
      this.batches.set(kind,{body:create(0xffffff),cabin:create(kind==='bike'?0x506866:0x648b91),count:0});
    }
  }
  dispose(){for(const b of this.batches.values())for(const mesh of [b.body,b.cabin]){mesh.dispose();mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();mesh.removeFromParent();}this.batches.clear();}
}
