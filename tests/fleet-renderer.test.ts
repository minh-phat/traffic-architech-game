import test from 'node:test';
import assert from 'node:assert/strict';
import { InstancedMesh, Matrix4 } from 'three';
import { FleetRenderer } from '../src/fleet-renderer';
import type { Vehicle } from '../src/simulation';

test('10,000 vehicles use six reusable instance batches with correct picking IDs and poses',()=>{
  const renderer=new FleetRenderer();
  const vehicles:Vehicle[]=Array.from({length:10000},(_,i)=>({id:i+1,kind:(['bike','car','truck'] as const)[i%3],speed:0,pose:{x:i,y:0,z:5,angle:0}}));
  renderer.update(vehicles,1,null);
  const batches=renderer.group.children as InstancedMesh[];
  assert.equal(batches.length,6);assert.equal(batches.reduce((n,b)=>n+b.count,0),20000);
  const carBody=batches[2],matrix=new Matrix4();
  assert.equal(carBody.userData.ids[0],2);carBody.getMatrixAt(0,matrix);assert.equal(matrix.elements[12],1);
  vehicles[1].pose.x=77;renderer.update(vehicles,1,1);
  assert.equal(renderer.group.children[2],carBody);carBody.getMatrixAt(0,matrix);assert.equal(matrix.elements[12],77);
  assert.equal(batches.reduce((n,b)=>n+b.count,0),19998);
  renderer.update([],1,null);assert.equal(batches.reduce((n,b)=>n+b.count,0),0);
  renderer.dispose();assert.equal(renderer.group.children.length,0);
});
