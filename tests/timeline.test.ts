import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, demoWorld } from '../src/simulation';
import { Timeline } from '../src/timeline';

function advance(sim:Simulation,timeline:Timeline,seconds:number){
  for(let i=0;i<seconds*30;i++){sim.step();timeline.record();}
}

test('rewind restores independent render data, counters and settings',()=>{
  const sim=new Simulation(demoWorld());
  sim.vehicles=[{id:1,kind:'car',speed:0,pose:{x:2,y:0,z:3,angle:0}}];
  const timeline=new Timeline(sim);
  advance(sim,timeline,2);
  const expected=sim.snapshot();
  sim.vehicles[0].pose.x=100;
  sim.target=75;sim.types.car=false;
  advance(sim,timeline,2);
  timeline.seek(2);
  assert.equal(sim.paused,true);
  assert.deepEqual(sim.snapshot(),expected);
  sim.vehicles[0].pose.z=99;
  timeline.seek(2);
  assert.deepEqual(sim.snapshot(),expected);
});

test('resuming branches history and reset discards an incompatible past',()=>{
  const sim=new Simulation(demoWorld());
  const timeline=new Timeline(sim);
  advance(sim,timeline,4);timeline.seek(2);
  timeline.record();assert.ok(timeline.end>3.9);
  sim.paused=false;advance(sim,timeline,1);
  assert.ok(timeline.end<3.1);assert.ok(timeline.end>2.9);
  sim.reset();timeline.reset();assert.equal(timeline.start,0);assert.equal(timeline.end,0);
});

test('large-fleet checkpoints restore packed numeric state without losing shared trips',async()=>{
  const {createTrafficLoad}=await import('../src/traffic-load');
  const sim=createTrafficLoad(1000);
  sim.vehicles[0].aiAwareness=[sim.vehicles[1].id,2];
  sim.vehicles[0].stopCause=5;sim.vehicles[0].commandedSpeed=0;
  const timeline=new Timeline(sim);
  const pose={...sim.vehicles[0].pose},trip=sim.vehicles[0].trip;
  sim.step(1);timeline.seek(0);
  assert.deepEqual(sim.vehicles[0].aiAwareness,[sim.vehicles[1].id,2]);
  sim.vehicles[0].aiAwareness!.length=0;timeline.seek(0);
  assert.equal(sim.vehicles[0].aiAwareness!.length,2);
  assert.equal(sim.vehicles[0].stopCause,5);assert.equal(sim.vehicles[0].commandedSpeed,0);
  assert.equal(sim.vehicles.length,1000);assert.deepEqual(sim.vehicles[0].pose,pose);assert.equal(sim.vehicles[0].trip,trip);
});
