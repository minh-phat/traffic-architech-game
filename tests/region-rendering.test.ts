import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CityScene } from '../src/scene';
import { VehicleInterpolation } from '../src/vehicle-interpolation';
import { cityWorld } from '../src/city-world';

test('regional static batching preserves geometry and palette with local culling bounds', () => {
  // Exercise the actual geometry builder without requiring a WebGL context.
  const scene = Object.create(CityScene.prototype) as CityScene;
  Object.assign(scene, { vehicleInterpolation: new VehicleInterpolation() });
  scene.city = new THREE.Group();
  scene.selectionRing = new THREE.Mesh();
  scene.renderer = { shadowMap: { needsUpdate: false } } as THREE.WebGLRenderer;
  const world = cityWorld();
  scene.rebuild(world);
  let meshes=0, coloured=0;
  scene.city.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    meshes++;
    const positions=object.geometry.getAttribute('position');
    assert.ok(positions.count>0);
    const colours=object.geometry.getAttribute('color');
    if(colours) {
      coloured++;
      assert.equal(colours.count,positions.count);
      assert.ok((object.material as THREE.MeshStandardMaterial).vertexColors);
    }
    assert.ok(object.frustumCulled);
    object.geometry.computeBoundingBox();
    assert.ok(Number.isFinite(object.geometry.boundingBox!.min.x));
  });
  assert.ok(meshes<1200, `Regional scene must stay batched, received ${meshes} meshes`);
  assert.ok(coloured>500, 'Tiles must preserve the architectural palette');
  assert.equal(scene.renderer.shadowMap.needsUpdate,true);
  // Rebuild also exercises disposal of the previous palette and tile geometry.
  scene.rebuild(world);
});
