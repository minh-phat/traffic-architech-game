import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, demoWorld } from '../src/simulation';
import { bodiesOverlap } from '../src/traffic-engine';
import { straight } from './traffic-fixtures';

test('homes create reachable trips with departure and arrival driveways',()=>{
  const sim=new Simulation(demoWorld());
  for(let i=0;i<30*30;i++)sim.step();
  assert.ok(sim.vehicles.length>10);
  assert.ok(sim.vehicles.every(v=>v.trip&&v.trip.from!==v.trip.to));
  assert.ok(sim.vehicles.some(v=>(v.travelled??0)>10));
  for(const v of sim.vehicles){assert.equal(sim.engine.network.lanes[v.trip!.legs[0].lane].type,'departure');assert.equal(sim.engine.network.lanes[v.trip!.legs.at(-1)!.lane].type,'arrival');}
});

test('a motorcycle passes a slower truck within one wide lane',()=>{
  const {sim,vehicle}=straight();
  const truck=vehicle(1,'truck',45,0,3),bike=vehicle(2,'bike',25,0,7);
  truck.desiredSpeed=3;bike.desiredSpeed=10;
  sim.vehicles=[truck,bike];
  for(let i=0;i<16*30;i++){
    sim.step();assert.equal(bodiesOverlap(truck.pose,truck.kind,bike.pose,bike.kind,0),false);
  }
  assert.ok((bike.s??0)>(truck.s??0)+5,`bike=${bike.s}, truck=${truck.s}, offset=${bike.offset}`);
  assert.ok(Math.abs(bike.offset??0)>.5);
});

test('a narrow lane and a no-passing sign prevent filtering past the truck',()=>{
  for(const noPassing of [false,true]){
    const {sim,world,vehicle}=straight(noPassing?5:3);
    world.roads[0].noPassing=noPassing;
    const truck=vehicle(1,'truck',45,0,3),bike=vehicle(2,'bike',25,0,7);truck.desiredSpeed=3;bike.desiredSpeed=10;sim.vehicles=[truck,bike];
    for(let i=0;i<16*30;i++){sim.step();assert.equal(bodiesOverlap(truck.pose,truck.kind,bike.pose,bike.kind,0),false);}
    assert.ok((bike.s??0)<(truck.s??0));
  }
});

test('speed limit constrains free driving and completed trips are removed',()=>{
  const {sim,world,vehicle}=straight(5,80);world.roads[0].speedLimit=4;
  const car=vehicle(1,'car',5);sim.vehicles=[car];
  for(let i=0;i<30*30;i++){sim.step();assert.ok(car.speed<=4.001);}
  assert.equal(sim.completed,1);assert.equal(sim.vehicles.length,0);
});

test('pause and invalid deltas preserve state; fixed substeps replay identically',()=>{
  const a=new Simulation(demoWorld()),b=new Simulation(demoWorld());
  for(const dt of [NaN,Infinity,0,-1])a.step(dt);assert.equal(a.time,0);
  a.paused=true;a.step(1);assert.equal(a.time,0);a.paused=false;
  a.step(2);for(let i=0;i<60;i++)b.step();assert.deepEqual(a.snapshot(),b.snapshot());
});
