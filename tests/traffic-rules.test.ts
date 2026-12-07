import test from 'node:test';
import { aiAwareness } from '../src/vehicle-ai-awareness';
import assert from 'node:assert/strict';
import { Simulation, World, pt, SPECS, type Vehicle } from '../src/simulation';
import { bodiesOverlap } from '../src/traffic-engine';
import type { TrafficLane, Trip } from '../src/traffic-network';

function junction(){
  const world=new World();world.addRoad([pt(-80,0),pt(80,0)],5);world.addRoad([pt(0,-80),pt(0,80)],5);
  return world;
}
function through(sim:Simulation,c:TrafficLane,id=1,distance=15){
  const incoming=sim.engine.network.lanes[c.incoming],out=sim.engine.network.lanes[c.outgoing];
  const trip:Trip={from:1,to:2,legs:[{lane:incoming.id,start:0,end:incoming.total},{lane:c.id,start:0,end:c.total},{lane:out.id,start:0,end:out.total}],distance:incoming.total+c.total+out.total};
  const v=sim.engine.createVehicle(id,'car',trip);v.s=incoming.total-distance;v.pose=incoming.at(v.s);v.speed=4;return v;
}
function connector(sim:Simulation,turn='straight'){
  return sim.engine.network.lanes.find(l=>l.type==='junction'&&l.turn===turn&&Math.hypot(sim.engine.network.lanes[l.incoming].at(sim.engine.network.lanes[l.incoming].total).x,sim.engine.network.lanes[l.incoming].at(sim.engine.network.lanes[l.incoming].total).z)<12)!;
}

test('red and yellow stop the whole body before the junction; green releases it',()=>{
  for(const color of ['red','yellow'] as const){
    const world=junction();world.lights=[{x:0,z:0,offset:0,phases:[{duration:100,horizontal:color,vertical:color}]}];
    const sim=new Simulation(world);sim.target=0;const c=connector(sim),v=through(sim,c);sim.vehicles=[v];
    for(let i=0;i<8*30;i++)sim.step();
    assert.equal(v.leg,0);assert.equal(v.speed,0);assert.ok(v.s!+SPECS.car.length/2<=sim.engine.network.lanes[c.incoming].total-.4);
    world.lights[0].phases=[{duration:100,horizontal:'green',vertical:'green'}];
    for(let i=0;i<6*30;i++)sim.step();assert.ok(v.leg!>=1);
  }
});

test('STOP requires a full stop and dwell before entering',()=>{
  const world=junction();for(const road of world.roads)road.control='stop';
  const sim=new Simulation(world);sim.target=0;const c=connector(sim),v=through(sim,c);sim.vehicles=[v];
  let stopped=0,entered=false;
  for(let i=0;i<15*30;i++){const previous=v.leg;sim.step();if(v.speed<.08&&v.leg===0)stopped+=sim.integrationStep;if(v.leg!==previous){entered=true;assert.ok(stopped>=.9);break;}}
  assert.ok(entered);
});

test('blocked exit keeps the approaching car outside the intersection',()=>{
  const sim=new Simulation(junction());sim.target=0;const c=connector(sim),v=through(sim,c),out=sim.engine.network.lanes[c.outgoing];
  // Two trucks cover both possible exit corridors.
  const blockers:Vehicle[]=[-1.1,1.1].map((offset,i)=>({id:10+i,kind:'truck',speed:0,pose:out.at(3,offset)}));
  sim.vehicles=[v,...blockers];for(let i=0;i<10*30;i++)sim.step();
  assert.equal(v.leg,0);assert.equal(v.state,'exit-blocked');
  for(let i=0;i<6;i++){
    const targets=aiAwareness(v,sim.vehicles);
    assert.ok(targets.some(target=>target.reasons.includes('Kiểm tra chỗ trống ở lối ra giao lộ')));
    sim.step();
  }
});

test('crossing traffic remains collision free and both approaches make progress',()=>{
  const world=junction();const sim=new Simulation(world);sim.target=0;
  const a=connector(sim),b=sim.engine.network.lanes.find(l=>l.type==='junction'&&l.turn==='straight'&&l.junction===a.junction&&Math.abs(Math.sin(sim.engine.network.lanes[l.incoming].at(0).angle-sim.engine.network.lanes[a.incoming].at(0).angle))>.8)!;
  const x=through(sim,a,1),y=through(sim,b,2);sim.vehicles=[x,y];
  for(let i=0;i<20*30;i++){sim.step();assert.equal(bodiesOverlap(x.pose,x.kind,y.pose,y.kind,0),false);}
  assert.ok(x.leg!>=1&&y.leg!>=1,`${x.state}, ${y.state}`);
});

test('roundabout routes respect circulation and entering traffic yields to circulating vehicles',()=>{
  const world=junction();world.roundabout(pt(0,0),12,5);
  const sim=new Simulation(world);sim.target=0;
  const entry=sim.engine.network.lanes.find(l=>l.type==='junction'&&l.enteringRoundabout)!;
  const circulating=sim.engine.network.lanes.find(l=>l.type==='junction'&&l.junction===entry.junction&&l.circulating&&sim.engine.network.conflicts(entry.id,l.id))!;
  assert.ok(entry&&circulating);
  const a=through(sim,entry,1,10),b=through(sim,circulating,2,6);sim.vehicles=[a,b];
  let yielded=false;
  for(let i=0;i<10*30;i++){sim.step();if(a.state==='yielding')yielded=true;assert.equal(bodiesOverlap(a.pose,a.kind,b.pose,b.kind,0),false);}
  assert.ok(yielded);assert.ok(b.leg!>=1);
});

test('road prohibitions exclude truck routes and forbidden turn connectors',()=>{
  const world=junction();world.houses=[{id:100,x:-45,z:14,kind:0,angle:Math.PI},{id:101,x:45,z:-14,kind:0,angle:0}];
  for(const road of world.roads){road.bannedKinds=['truck'];road.allowedTurns=['straight'];}
  const sim=new Simulation(world);
  assert.equal(sim.engine.network.plan(0,1,'truck'),null);
  assert.ok(sim.engine.network.lanes.filter(l=>l.type==='junction').every(l=>l.turn==='straight'));
});

test('a checkpoint replay reproduces spawning, routing and movement',()=>{
  const sim=new Simulation(junction());sim.world.houses=[{id:100,x:-45,z:14,kind:0,angle:Math.PI},{id:101,x:45,z:-14,kind:0,angle:0}];sim.reset();
  for(let i=0;i<10*30;i++)sim.step();const checkpoint=sim.snapshot();
  for(let i=0;i<10*30;i++)sim.step();const expected=sim.snapshot();
  sim.restore(checkpoint);for(let i=0;i<10*30;i++)sim.step();
  assert.deepEqual(sim.snapshot(),expected);
});

test('oriented body checks retain diagonal truck corners in the broad phase',()=>{
  const angle=1.22;
  assert.equal(bodiesOverlap({x:0,y:0,z:0,angle},'truck',{x:6.6,y:0,z:0,angle},'truck',0),true);
  assert.equal(bodiesOverlap({x:0,y:0,z:0,angle},'truck',{x:6.6,y:4,z:0,angle},'truck',0),false);
});

test('spawned city traffic remains free of body overlaps across turns and driveways',async()=>{
  const {cityWorld}=await import('../src/city-world');
  const sim=new Simulation(cityWorld());sim.target=150;
  for(let tick=0;tick<60*30;tick++){
    sim.step();if(tick%5)continue;
    for(let i=0;i<sim.vehicles.length;i++)for(let j=i+1;j<sim.vehicles.length;j++){
      const a=sim.vehicles[i],b=sim.vehicles[j];
      assert.equal(bodiesOverlap(a.pose,a.kind,b.pose,b.kind,0),false,`Overlap at ${sim.time}: ${a.id} (${a.state}) / ${b.id} (${b.state})`);
    }
  }
});

test('a vehicle whose front crossed on green keeps clearing after the phase turns red',()=>{
  const world=junction();world.lights=[{x:0,z:0,offset:0,phases:[{duration:100,horizontal:'green',vertical:'green'}]}];
  const sim=new Simulation(world);sim.target=0;const c=connector(sim),v=through(sim,c,1,2.5);sim.vehicles=[v];
  sim.step();assert.equal(v.reservation,c.id);
  world.lights[0].phases=[{duration:100,horizontal:'red',vertical:'red'}];
  for(let i=0;i<6*30;i++)sim.step();assert.ok(v.leg!>=1);
});
