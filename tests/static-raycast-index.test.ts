import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { StaticRaycastIndex } from '../src/static-raycast-index';

function mesh(x:number,y:number,z:number,w=2,h=4,d=2) {
  const object = new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
  object.position.set(x,y,z);object.updateMatrixWorld(true);
  return object;
}

test('indexed raycasts match exact geometry for rotated objects, bridges and a map-sized ground', () => {
  const objects = [mesh(0,-.6,0,4000,.8,3000),mesh(0,2,5),mesh(-4,6,12,20,1,12)];
  const house = mesh(5,3,10,8,6,4);house.rotation.y=.7;house.updateMatrixWorld(true);objects.push(house);
  for(let i=0;i<100;i++)objects.push(mesh(100+i*20,3,20));
  const index = new StaticRaycastIndex(objects),caster = new THREE.Raycaster();
  const eyes=[new THREE.Vector3(0,1.4,0),new THREE.Vector3(2,9,9),new THREE.Vector3(5,2,10)];
  for(const eye of eyes)for(let i=0;i<48;i++)for(const range of [2,15,50]) {
    caster.set(eye,new THREE.Vector3(Math.sin(i),Math.sin(i*.7)*.6,Math.cos(i)).normalize());
    caster.near=.01;caster.far=range;
    const expected=caster.intersectObjects(objects,false),actual=caster.intersectObject(index.root,false);
    assert.equal(actual.length,expected.length);
    for(let j=0;j<expected.length;j++)assert.ok(Math.abs(actual[j].distance-expected[j].distance)<1e-7);
  }
});

test('rays inside a large bounding box still find nearby geometry before far', () => {
  const surrounding=mesh(0,0,0,4000,4000,4000),wall=mesh(0,0,5);
  const index=new StaticRaycastIndex([surrounding,wall]);
  const raycaster=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,1),.01,10);
  const hits=raycaster.intersectObject(index.root);
  assert.equal(hits[0].object,wall);assert.equal(hits[0].distance,4);
});

test('distant geometry never reaches triangle raycasting and detached sources are released', () => {
  const objects=[mesh(0,0,5)];
  for(let i=0;i<1000;i++)objects.push(mesh(100+i*5,0,5));
  let checks=0,disposed=0;
  for(const object of objects) {
    const original=object.raycast.bind(object);
    object.raycast=(raycaster,hits)=>{checks++;original(raycaster,hits);};
    object.geometry.addEventListener('dispose',()=>disposed++);
  }
  const index=new StaticRaycastIndex(objects);
  const raycaster=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,1),.01,30);
  assert.ok(raycaster.intersectObject(index.root).length>0);
  assert.equal(checks,1,'Only the nearby wall should execute triangle tests');
  index.dispose();assert.equal(disposed,objects.length);
  assert.equal(raycaster.intersectObject(index.root).length,0);
});
