import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, World, Route, pt, overlaps, type Vehicle } from '../src/simulation';

test('staggered high-density perception replays exactly and preserves queue clearance',()=>{
  const sim=new Simulation(new World(),()=>.5);sim.target=0;
  const route=new Route([{...pt(0,0),width:3.2},{...pt(0,10000),width:3.2}],[]);
  sim.vehicles=Array.from({length:125},(_,id):Vehicle=>({id,route,s:100+id*15,pose:route.at(100+id*15),kind:'car',speed:3,velocity:3,offset:0,targetOffset:0,waiting:0,age:0,arrived:false,blocked:false,decision:10}));
  assert.equal(sim.integrationStep,1/30);
  sim.step(sim.integrationStep);const checkpoint=sim.snapshot();
  const run=()=>{for(let i=0;i<12;i++){sim.step(sim.integrationStep);for(let j=1;j<sim.vehicles.length;j++)assert.equal(overlaps(sim.vehicles[j-1].pose,'car',sim.vehicles[j].pose,'car',0),false);}};
  run();const expected=sim.snapshot();sim.restore(checkpoint);run();assert.deepEqual(sim.snapshot(),expected);
});
