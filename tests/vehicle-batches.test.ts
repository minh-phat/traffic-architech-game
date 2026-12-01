import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { VehicleBatches } from '../src/vehicle-batches';

test('vehicle instances grow, retain picking IDs, lamp visibility and world transforms',()=>{
  const renderer=new VehicleBatches(),geometry=new THREE.BoxGeometry(),material=new THREE.MeshBasicMaterial();
  const vehicles=Array.from({length:150},(_,id)=>{
    const group=new THREE.Group();group.userData={kind:'car',vehicleId:id};group.position.x=id*4;
    group.add(new THREE.Mesh(geometry,material));return group;
  });
  renderer.update(vehicles);
  assert.equal(renderer.group.children.length,1);
  const batch=renderer.group.children[0] as THREE.InstancedMesh;
  assert.equal(batch.count,150);assert.equal(batch.userData.ids[149],149);
  const matrix=new THREE.Matrix4();batch.getMatrixAt(149,matrix);assert.equal(matrix.elements[12],596);
  vehicles[0].visible=false;vehicles[1].children[0].visible=false;
  renderer.update(vehicles);assert.equal(batch.count,148);assert.equal(batch.userData.ids[0],2);
  renderer.update([]);assert.equal(batch.count,0);
});

test('overview batches use body transforms and preserve selected vehicle details',()=>{
  const batches=new VehicleBatches();
  const vehicles=Array.from({length:2},(_,id)=>{
    const group=new THREE.Group();group.userData={kind:'car',vehicleId:id};
    group.position.set(10+id,2,3);group.rotation.y=Math.PI/2;
    for(let i=0;i<2;i++){
      const mesh=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());
      mesh.position.z=i+1;group.add(mesh);
    }
    return group;
  });
  batches.update(vehicles,true,1);
  assert.equal(batches.group.children.reduce((sum,batch)=>sum+(batch as THREE.InstancedMesh).count,0),3);
  const body=batches.group.children[0] as THREE.InstancedMesh;
  const matrix=new THREE.Matrix4();body.getMatrixAt(0,matrix);
  assert.equal(matrix.elements[12],11);
  batches.update(vehicles);
  assert.equal(batches.group.children.reduce((sum,batch)=>sum+(batch as THREE.InstancedMesh).count,0),4);
});
