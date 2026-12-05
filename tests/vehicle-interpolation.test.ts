import test from 'node:test';
import assert from 'node:assert/strict';
import { VehicleInterpolation } from '../src/vehicle-interpolation';
import type { Vehicle } from '../src/simulation';

const car = (): Vehicle => ({ id: 1, kind: 'car', speed: 10, pose: { x: 0, y: 0, z: 0, angle: 0 } });

test('buffered motion continues between irregular worker deliveries', () => {
  const interpolation = new VehicleInterpolation(), vehicle = car();
  for (const at of [0, 33, 67, 133, 167]) {
    vehicle.pose.x = at / 100;
    interpolation.update([vehicle], at / 1000, false, at);
  }
  for (const at of [180, 196, 212, 228, 244, 260]) {
    interpolation.update([vehicle], .167, false, at);
    assert.ok(Math.abs(interpolation.get(vehicle).x - (at - 100) / 100) < 1e-9);
  }
  assert.equal(vehicle.pose.x, 1.67);
});

test('pause and rewind immediately use authoritative poses and remove stale vehicles', () => {
  const interpolation = new VehicleInterpolation(), vehicle = car();
  interpolation.update([vehicle], 0, false, 0);
  vehicle.pose.x = 20;
  interpolation.update([vehicle], 1, true, 33);
  assert.equal(interpolation.get(vehicle).x, 20);
  vehicle.pose.x = 5;
  interpolation.update([vehicle], .5, false, 50);
  assert.equal(interpolation.get(vehicle).x, 5);
  interpolation.update([], .6, false, 67);
  vehicle.pose.x = 99;
  assert.equal(interpolation.get(vehicle).x, 99);
});

test('angles interpolate across the shortest arc and stop at the newest snapshot', () => {
  const interpolation = new VehicleInterpolation(), vehicle = car();
  vehicle.pose.angle = Math.PI - .1;
  interpolation.update([vehicle], 0, false, 0);
  vehicle.pose.angle = -Math.PI + .1;
  interpolation.update([vehicle], .1, false, 100);
  interpolation.update([vehicle], .1, false, 150);
  assert.ok(Math.abs(interpolation.get(vehicle).angle - Math.PI) < 1e-9);
  interpolation.update([vehicle], .1, false, 1000);
  assert.ok(Math.abs(Math.sin(interpolation.get(vehicle).angle) - Math.sin(vehicle.pose.angle)) < 1e-9);
});
