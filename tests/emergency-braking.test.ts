import test from 'node:test';
import assert from 'node:assert/strict';
import { SPECS, type Vehicle } from '../src/simulation';
import { bodiesOverlap } from '../src/traffic-engine';
import { straight } from './traffic-fixtures';

for(const kind of ['bike','car','truck'] as const){
  test(`${kind} stops immediately for a sudden close obstacle before its next decision`,()=>{
    const {sim,lane,vehicle}=straight(3);
    const v=vehicle(1,kind,30,0,SPECS[kind].speed);
    v.decisionAt=100;v.targetSpeed=v.speed;
    const obstacle:Vehicle={id:2,kind,speed:0,pose:lane.at(30+SPECS[kind].length+.3)};
    sim.vehicles=[v,obstacle];
    const before={...v.pose};
    sim.step();
    assert.equal(v.speed,0);
    assert.equal(v.velocity,0);
    assert.deepEqual(v.pose,before);
    assert.equal(v.braking,true);
    assert.ok(v.decisionAt<100,'hazard triggers an immediate steering decision');
    assert.equal(bodiesOverlap(v.pose,kind,obstacle.pose,kind),false);
  });
}

test('an approaching obstacle applies the increased emergency braking force',()=>{
  const {sim,lane,vehicle}=straight(3);
  const v=vehicle(1,'car',30,0,12);
  const obstacle:Vehicle={id:2,kind:'car',speed:0,pose:lane.at(30+SPECS.car.length+4)};
  sim.vehicles=[v,obstacle];
  sim.step();
  assert.ok(Math.abs(v.speed-(12-SPECS.car.emergencyBrake*sim.integrationStep))<1e-8);
  assert.ok(Math.abs(v.acceleration+SPECS.car.emergencyBrake)<1e-8);
  assert.equal(bodiesOverlap(v.pose,v.kind,obstacle.pose,obstacle.kind),false);
});
