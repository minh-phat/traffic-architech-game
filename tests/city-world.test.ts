import test from 'node:test';
import assert from 'node:assert/strict';
import { cityWorld } from '../src/city-world';
import { MAP, insideMap } from '../src/map-config';
import { World, demoWorld, planRoute, pt } from '../src/simulation';

test('expanded city retains the original homes and fills connected outer districts', () => {
  const world = cityWorld();
  assert.equal(world.houses.length, 168);
  assert.ok(world.roads.length >= 100);
  assert.deepEqual(world.houses.slice(0, 28), demoWorld().houses);
  for (const xSide of [-1, 1]) for (const zSide of [-1, 1]) {
    assert.ok(world.houses.filter(h => h.x * xSide > 100 && h.z * zSide > 100).length >= 5);
  }
  for (const road of world.roads) for (const p of road.points) assert.ok(insideMap(p.x, p.z));
  for (const h of world.houses) {
    assert.ok(insideMap(h.x, h.z));
    assert.ok(Math.abs(h.x - MAP.riverX) > MAP.riverBankWidth / 2 + 4);
    const q = world.nearest(pt(h.x, h.z))!;
    assert.ok(q.distance <= 26 && q.distance >= q.road.width * (q.road.oneWay ? .5 : 1) + 4 - .01,
      `House ${h.id} must have space beside its road`);
    assert.ok(q.point.y < .1, 'Driveways must meet ground-level streets');
    for (const other of world.houses) if (h !== other) assert.ok(Math.hypot(h.x - other.x, h.z - other.z) >= 9);
  }
});

test('every house is reachable in both directions by the widest vehicle', () => {
  const world = cityWorld(), anchor = world.houses[0];
  for (const house of world.houses.slice(1)) {
    assert.ok(planRoute(world, anchor, house, { kind: 'truck' }), `Cannot reach house ${house.id}`);
    assert.ok(planRoute(world, house, anchor, { kind: 'truck' }), `Cannot leave house ${house.id}`);
  }
});

test('outer river crossings are elevated and signal locations are real junctions', () => {
  const world = cityWorld();
  for (const z of [-180, -105, 105, 180]) {
    const crossing = world.nearest(pt(MAP.riverX, z))!;
    assert.ok(crossing.distance < .01);
    assert.ok(crossing.point.y > 5);
  }
  for (const light of world.lights) {
    const branches = world.roads.flatMap(r => [r.points[0], r.points.at(-1)!])
      .filter(p => Math.hypot(p.x - light.x, p.z - light.z) < .1 && p.y < .1);
    assert.ok(branches.length >= 3, `Signal at ${light.x},${light.z} has no junction`);
  }
  const copy = new World();
  copy.restore(world.serialize());
  assert.equal(copy.serialize(), world.serialize());
  assert.equal(cityWorld().serialize(), world.serialize(), 'Layout must be deterministic');
});

test('construction uses the expanded land boundary', () => {
  assert.ok(insideMap(280, 230));
  assert.ok(!insideMap(291, 0));
  assert.ok(!insideMap(0, MAP.centerZ + 241));
});
