import test from 'node:test';
import assert from 'node:assert/strict';
import { straight } from './traffic-fixtures';
import { STOP_CAUSES, passingRestrictionMask, vehicleDiagnostics } from '../src/vehicle-diagnostics';
import { VehicleTrajectoryGuide } from '../src/vehicle-trajectory-guide';
import type { LineSegments } from 'three';

const cause=(name:typeof STOP_CAUSES[number])=>STOP_CAUSES.indexOf(name);

test('stopped truck reports the actual corridor limit and blocker geometry without mutating physics',()=>{
  const {sim,lane,vehicle}=straight(3);
  const truck=vehicle(571,'truck',30,0,8);
  const blocker={id:252,kind:'car' as const,speed:0,pose:lane.at(35.6)};
  sim.vehicles=[truck,blocker];sim.step();
  assert.equal(truck.stopCause,cause('corridor'));
  const before=sim.snapshot(),data=vehicleDiagnostics(sim,truck);
  assert.equal(data.stop.code,'corridor');assert.equal(data.stop.stationary,true);
  assert.ok(Math.abs(data.commandedSpeedMps!)<1e-8);assert.equal(data.blocker?.id,252);
  assert.ok(data.blocker!.safetyGapM<.1);
  assert.equal(data.trajectory.points[0].x,truck.pose.x);
  assert.equal(data.trajectory.points.at(-1)!.distance,60);
  assert.deepEqual(sim.snapshot(),before);
  assert.deepEqual(JSON.parse(JSON.stringify(data)),data);
});

test('avoidance restrictions share the driver predicate and expose reservation locks',()=>{
  const {sim,lane,vehicle}=straight(3);
  const v=vehicle(1,'truck',lane.total-5);
  sim.vehicles=[v];
  assert.ok(passingRestrictionMask(v,lane,5));
  let data=vehicleDiagnostics(sim,v);
  assert.equal(data.avoidance.eligible,false);
  assert.ok(data.avoidance.restrictions.some(s=>s.includes('Quá gần')));
  assert.equal(data.trajectory.points.at(-1)!.distance,5);
  v.s=30;v.pose=lane.at(30);lane.type='junction';v.reservation=lane.id;v.reservationOffset=.1;
  data=vehicleDiagnostics(sim,v);
  assert.equal(data.reservation.locked,true);assert.equal(data.reservation.offsetM,.1);
  assert.equal(data.avoidance.eligible,false);
  assert.ok(data.trajectory.points.every(p=>p.reserved));
});

test('preview follows connected legs, respects elevation and bounds pathological routes',()=>{
  const {sim,lane,vehicle}=straight();
  const v=vehicle(1,'car',lane.total-2);
  // Reuse lane geometry with a different leg start to exercise leg traversal.
  v.trip={...v.trip!,legs:[{lane:lane.id,start:0,end:lane.total},{lane:lane.id,start:10,end:20}]};
  lane.points.forEach(p=>p.y=3);
  const data=vehicleDiagnostics(sim,v);
  assert.equal(data.trajectory.points.at(-1)!.distance,12);
  assert.equal(data.trajectory.points.at(-1)!.y,3);
  v.trip.legs=Array.from({length:10000},()=>({lane:lane.id,start:0,end:0}));v.s=0;
  assert.equal(vehicleDiagnostics(sim,v).trajectory.points.length,1);
});

test('guide allocates once, throttles updates, handles rewind and clears selection',()=>{
  const {sim,vehicle}=straight(),v=vehicle(1,'truck',30);sim.vehicles=[v];
  const guide=new VehicleTrajectoryGuide();
  guide.update(sim,undefined,0);assert.equal(guide.updates,0);
  guide.update(sim,v,0);assert.equal(guide.group.visible,true);
  const line=guide.group.children.find(c=>c.type==='LineSegments') as LineSegments;
  const geometry=line.geometry,buffer=geometry.getAttribute('position').array;
  for(let i=1;i<100;i++)guide.update(sim,v,i);
  assert.equal(guide.updates,1);
  guide.update(sim,v,100);assert.equal(guide.updates,2);
  assert.equal(line.geometry,geometry);assert.equal(geometry.getAttribute('position').array,buffer);
  sim.time=-1;guide.update(sim,v,101);assert.equal(guide.updates,3);
  for(const child of guide.group.children){
    if(child.type!=='LineSegments')continue;
    const g=(child as LineSegments).geometry;
    assert.ok(g.drawRange.count<=g.getAttribute('position').count);
  }
  guide.update(sim,undefined,102);assert.equal(guide.group.visible,false);assert.equal(guide.diagnostics,null);
});
