import test from 'node:test';
import assert from 'node:assert/strict';
import { cityWorld } from '../src/city-world';
import { MAP, insideMap } from '../src/map-config';
import { World, demoWorld, pt } from '../src/simulation';

test('expanded city retains the original homes and fills connected outer districts', () => {
  const world = cityWorld();
  assert.ok(world.houses.length >= 1000);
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
  assert.equal(MAP.width * MAP.depth, 600 * 500 * 40);
  assert.ok(insideMap(280, 230));
  assert.ok(insideMap(1980, MAP.centerZ + 1480));
  assert.ok(!insideMap(1991, 0));
  assert.ok(!insideMap(0, MAP.centerZ + 1491));
});

test('regional avenues connect every outer district to the original city', () => {
  const world = cityWorld();
  const key = (p: {x:number;z:number}) => `${Math.round(p.x*10)/10},${Math.round(p.z*10)/10}`;
  const links = new Map<string, Set<string>>();
  for (const road of world.roads) {
    const a=key(road.points[0]), b=key(road.points.at(-1)!);
    if (!links.has(a)) links.set(a,new Set());
    if (!links.has(b)) links.set(b,new Set());
    links.get(a)!.add(b); links.get(b)!.add(a);
  }
  const visited = new Set<string>(), queue = ['-220,-180'];
  for (let i=0;i<queue.length;i++) {
    const node=queue[i]; if(visited.has(node)) continue;
    visited.add(node); queue.push(...(links.get(node) ?? []));
  }
  assert.equal(visited.size, links.size, 'All streets must belong to the same connected region');
  for (const x of [-1800,1800]) for (const z of [-1350,1350]) {
    assert.ok(visited.has(`${x},${z}`));
    assert.ok(world.houses.some(h=>Math.abs(h.x-x)<100&&Math.abs(h.z-z)<150));
  }
});
