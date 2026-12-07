import test from 'node:test';
import assert from 'node:assert/strict';
import { type Vehicle } from '../src/simulation';
import { aiAwareness, aiAwarenessLinks, AI_REASONS } from '../src/vehicle-ai-awareness';
import { straight } from './traffic-fixtures';

test('AI reports an emergency obstacle and drops it after it leaves the corridor', () => {
  const { sim, lane, vehicle } = straight(3);
  const car = vehicle(1, 'car', 30, 0, 12);
  car.decisionAt = 100; car.targetSpeed = 12;
  const obstacle: Vehicle = { id: 2, kind: 'car', speed: 0, pose: lane.at(34.2) };
  const unrelated: Vehicle = { id: 3, kind: 'car', speed: 0, pose: { ...lane.at(34), x: 8 } };
  sim.vehicles = [car, obstacle, unrelated];
  sim.step();
  assert.equal(car.speed, 0);
  const targets = aiAwareness(car, sim.vehicles);
  assert.deepEqual(targets.map(v => v.id), [2]);
  assert.ok(targets[0].reasons.includes('Tính tốc độ an toàn / giữ khoảng cách'));
  assert.deepEqual(aiAwarenessLinks(car, sim.vehicles).front.map(v => v.id), [2]);
  obstacle.pose.x += 20;
  sim.step();
  assert.deepEqual(aiAwareness(car, sim.vehicles), []);
});

test('rear vehicles are reported when they prevent a proposed steering corridor', () => {
  const { sim, lane, vehicle } = straight(8);
  const car = vehicle(1, 'car', 30, 0, 6);
  car.targetOffset = 1; car.targetSpeed = 6; car.decisionAt = 100;
  const rear: Vehicle = { id: 2, kind: 'car', speed: 12, pose: lane.at(26, 1) };
  sim.vehicles = [car, rear];
  sim.step();
  const targets = aiAwareness(car, sim.vehicles);
  assert.equal(targets[0].id, 2);
  assert.equal(targets[0].rear, true);
  assert.ok(targets[0].reasons.includes('Kiểm tra khoảng trống để đánh lái / vượt'));
  assert.deepEqual(aiAwarenessLinks(car, sim.vehicles).rear.map(v => v.id), [2]);
});

test('AI traces survive snapshot restore and filter removed or inactive vehicles', () => {
  const { sim, vehicle } = straight();
  const car = vehicle(1, 'car', 30), other = vehicle(2, 'car', 40);
  car.aiAwareness = [2, AI_REASONS.junction | AI_REASONS.collision];
  sim.vehicles = [car, other];
  const snapshot = sim.snapshot();
  car.aiAwareness.length = 0;
  sim.restore(snapshot);
  assert.equal(aiAwareness(sim.vehicles[0], sim.vehicles)[0].reasons.length, 2);
  sim.vehicles[1].inGarage = true;
  assert.deepEqual(aiAwareness(sim.vehicles[0], sim.vehicles), []);
  assert.deepEqual(aiAwareness(sim.vehicles[0], [sim.vehicles[0]]), []);
});
