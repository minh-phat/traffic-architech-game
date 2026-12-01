import * as THREE from 'three';

/** Vehicle groups are CPU-side poses/picking proxies. Only these shared
 * instance batches are submitted to WebGL, including dynamic lamp visibility. */
export class VehicleBatches {
  readonly group=new THREE.Group();
  private batches=new Map<string,THREE.InstancedMesh>();
  private counts=new Map<string,number>();
  update(vehicles:Iterable<THREE.Group>,simplified=false,selectedId:number|null=null){
    this.counts.clear();
    for(const vehicle of vehicles){
      if(!vehicle.visible)continue;
      const bodyOnly=simplified&&vehicle.userData.vehicleId!==selectedId;
      if(bodyOnly){
        vehicle.updateWorldMatrix(true,false);
        const body=vehicle.children[0];
        body.updateMatrix();body.matrixWorld.multiplyMatrices(vehicle.matrixWorld,body.matrix);
      }else vehicle.updateMatrixWorld(true);
      vehicle.children.forEach((child,index)=>{
        if(bodyOnly&&index!==0)return;
        if(!(child instanceof THREE.Mesh)||!child.visible||Array.isArray(child.material))return;
        const material=child.material as THREE.MeshStandardMaterial;
        const key=`${vehicle.userData.kind}:${index}:${material.type}:${material.color?.getHex()}`;
        const count=this.counts.get(key)??0;
        let batch=this.batches.get(key);
        if(!batch||count>=batch.instanceMatrix.count){
          const replacement=new THREE.InstancedMesh(batch?.geometry??child.geometry.clone(),batch?.material??child.material.clone(),batch?batch.instanceMatrix.count*2:64);
          replacement.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          replacement.frustumCulled=false;
          replacement.castShadow=child.castShadow;replacement.receiveShadow=child.receiveShadow;
          replacement.userData.ids=batch?.userData.ids??[];
          if(batch){for(let i=0;i<count;i++){const matrix=new THREE.Matrix4();batch.getMatrixAt(i,matrix);replacement.setMatrixAt(i,matrix);}batch.removeFromParent();batch.dispose();}
          batch=replacement;this.batches.set(key,batch);this.group.add(batch);
        }
        batch.setMatrixAt(count,child.matrixWorld);
        batch.userData.ids[count]=vehicle.userData.vehicleId;
        this.counts.set(key,count+1);
      });
    }
    for(const [key,batch] of this.batches){batch.count=this.counts.get(key)??0;batch.instanceMatrix.needsUpdate=true;}
  }
}
