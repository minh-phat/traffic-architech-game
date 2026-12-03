import test from 'node:test';
import assert from 'node:assert/strict';
import { junctionCorners, insideCorner, cornerClearance } from '../src/junction-geometry';
import { World, pt } from '../src/simulation';

test('a four-way intersection gains four tangent, rounded pavement corners',()=>{
  const world=new World();world.addRoad([pt(-40,0),pt(40,0)],5);world.addRoad([pt(0,-40),pt(0,40)],5);
  const corners=junctionCorners(world);
  assert.equal(corners.length,4);
  const corner=corners.find(c=>insideCorner(pt(5.25,5.25),c))!;
  assert.ok(corner,'the sharp inside corner must become drivable pavement');
  assert.ok(cornerClearance(pt(5.25,5.25),corner)>.6);
  assert.ok(!corners.some(c=>insideCorner(pt(6.5,6.5),c)),'the surrounding block remains outside the road');
  const first=corner.arc[0],last=corner.arc.at(-1)!;
  assert.ok(Math.abs(first.z-5)<1e-8||Math.abs(first.x-5)<1e-8);
  assert.ok(Math.abs(last.z-5)<1e-8||Math.abs(last.x-5)<1e-8);
});

test('fillets handle angled and unequal-width arms, but keep bridges and roundabout islands separate',()=>{
  const world=new World();world.addRoad([pt(-40,0),pt(0,0)],4);world.addRoad([pt(0,0),pt(25,35)],6);
  assert.equal(junctionCorners(world).length,1);
  assert.ok(junctionCorners(world)[0].arc.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
  const bridge=new World();bridge.addRoad([pt(-40,0),pt(0,0)],5);bridge.addRoad([pt(0,0,6),pt(0,40,6)],5);
  assert.equal(junctionCorners(bridge).length,0);
  const straight=new World();straight.addRoad([pt(-40,0),pt(0,0)]);straight.addRoad([pt(0,0),pt(40,0)]);
  assert.equal(junctionCorners(straight).length,0);
  const circle=new World();circle.addRoad([pt(-40,0),pt(40,0)]);circle.addRoad([pt(0,-40),pt(0,40)]);circle.roundabout(pt(0,0));
  assert.equal(junctionCorners(circle).length,0);
});
