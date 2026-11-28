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
