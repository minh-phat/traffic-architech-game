import { MAP, insideMap } from './map-config';
import { demoWorld, dist, pt, sampled, type Point } from './simulation';

/** Keep the original neighbourhood as the core of a connected, larger city. */
export function cityWorld() {
  const world = demoWorld();
  // Leave level approaches for the original homes before climbing over the water.
  const bridgeHeight = (x: number) => Math.abs(x - MAP.riverX) < 14
    ? Math.cos((x - MAP.riverX) / 14 * Math.PI / 2) * 5.2 : 0;
  for (const road of world.roads) if (road.points.some(p => p.y > 1)) {
    road.points = road.points.map(p => ({ ...p, y: bridgeHeight(p.x) }));
  }
  const street = (a: Point, b: Point, width = 5) => {
    const points = sampled([a, b]).map(p => ({ ...p,
      y: bridgeHeight(p.x),
    }));
    world.addRoad(points, width);
  };

  // Two cross-town avenues and two inner distributors cross the river on bridges.
  for (const z of [-180, -105, 105, 180]) street(pt(-220, z), pt(240, z), Math.abs(z) === 180 ? 6 : 5);
  for (const x of [-220, -130, 150, 240]) street(pt(x, -180), pt(x, 180), x === -220 || x === 240 ? 6 : 5);

  // Continue the old perimeter without cutting through the existing houses.
  for (const x of [-70, 66]) {
    street(pt(x, -105), pt(x, -40));
    street(pt(x, 40), pt(x, 105));
  }
  for (const z of [-40, 0, 40]) street(pt(-220, z), pt(-70, z), z === 0 ? 5 : 4);
  for (const z of [-40, 40]) street(pt(66, z), pt(240, z));

  // Finer residential blocks in the west, and a wider eastern commercial spine.
  street(pt(-175, -180), pt(-175, 180), 4);
  street(pt(195, -180), pt(195, 180), 6);
  for (const z of [-140, 140]) {
    street(pt(-220, z), pt(-70, z), 4);
    street(pt(66, z), pt(240, z), 5);
  }
  // Join these local streets to the inner distributors.
  street(pt(-70, -180), pt(-70, -105), 4);
  street(pt(-70, 105), pt(-70, 180), 4);
  street(pt(66, -180), pt(66, -105));
  street(pt(66, 105), pt(66, 180));

  // Major avenues have priority over residential streets at unsignalled nodes.
  for (const road of world.roads) if (road.width >= 6) road.priority = 1;
  for (const [i, [x, z]] of [[-130, -105], [-130, 105], [150, -105], [150, 105], [195, -40], [195, 40]].entries()) {
    world.lights.push({ x, z, offset: i * 4 });
  }

  // Shuffle valid roadside lots deterministically, so housing spans every district.
  const candidates: Point[] = [];
  const junctions = world.roads.flatMap(r => [r.points[0], r.points.at(-1)!]);
  for (const road of world.roads) {
    if (road.roundabout) continue;
    let walked = 0, nextLot = 18;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1], b = road.points[i], length = dist(a, b);
      while (nextLot <= walked + length) {
        const t = (nextLot - walked) / (length || 1);
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        if (a.y < .1 && b.y < .1 && junctions.every(p => Math.hypot(p.x - x, p.z - z) > 16)) {
          for (const side of [-1, 1]) candidates.push(pt(x + (b.z - a.z) / length * (road.width + 8) * side,
            z - (b.x - a.x) / length * (road.width + 8) * side));
        }
        nextLot += 22;
      }
      walked += length;
    }
  }
  let seed = 2026;
  for (let i = candidates.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = Math.floor(seed / 4294967296 * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (const p of candidates) {
    if (world.houses.length >= 168) break;
    if (!insideMap(p.x, p.z, 18) || Math.abs(p.x - MAP.riverX) < MAP.riverBankWidth / 2 + 5) continue;
    const nearest = world.nearest(p);
    if (!nearest || nearest.point.y > .1) continue;
    const kind = p.x > 100 ? (world.houses.length % 2 ? 1 : 2)
      : p.x < -100 ? (world.houses.length % 2 ? 0 : 3) : world.houses.length % 4;
    world.addHouse(p, kind);
  }
  return world;
}
