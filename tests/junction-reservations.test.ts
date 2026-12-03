import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, World, pt, type Vehicle, type VehicleKind } from '../src/simulation';
import { bodiesOverlap } from '../src/traffic-engine';
import type { TrafficLane, Trip } from '../src/traffic-network';

function fixture(){
  const world=new World();world.addRoad([pt(-80,0),pt(80,0)],5);world.addRoad([pt(0,-80),pt(0,80)],5);
  const sim=new Simulation(world);sim.target=0;const network=sim.engine.network;
  const connectors=network.lanes.filter(c=>c.type==='junction'&&Math.hypot(network.lanes[c.incoming].at(network.lanes[c.incoming].total).x,network.lanes[c.incoming].at(network.lanes[c.incoming].total).z)<12);
  const west=connectors.find(c=>c.turn==='straight'&&network.lanes[c.incoming].at(0).x< -20)!;
  const east=connectors.find(c=>c.turn==='straight'&&network.lanes[c.incoming].at(0).x>20)!;
  const south=connectors.find(c=>c.turn==='straight'&&network.lanes[c.incoming].at(0).z< -20)!;
  const crossing={x:south.at(0).x,y:0,z:west.at(0).z};
  const westCross=west.locate(crossing).s,southCross=south.locate(crossing).s;
  function vehicle(id:number,c:TrafficLane,kind:VehicleKind='car',distance=5,offset=0,speed=4){
    const incoming=network.lanes[c.incoming],out=network.lanes[c.outgoing];
    const trip:Trip={from:1,to:2,legs:[{lane:incoming.id,start:0,end:incoming.total},{lane:c.id,start:0,end:c.total},{lane:out.id,start:0,end:out.total}],distance:incoming.total+c.total+out.total};
    const v=sim.engine.createVehicle(id,kind,trip);v.s=incoming.total-distance;v.offset=v.targetOffset=offset;v.speed=speed;v.pose=incoming.at(v.s,offset);return v;
  }
  function run(seconds:number){
    let peak=0;
    for(let i=0;i<seconds*30;i++){
      sim.step();peak=Math.max(peak,sim.vehicles.filter(v=>v.leg===1).length);
      for(let a=0;a<sim.vehicles.length;a++)for(let b=a+1;b<sim.vehicles.length;b++)assert.equal(bodiesOverlap(sim.vehicles[a].pose,sim.vehicles[a].kind,sim.vehicles[b].pose,sim.vehicles[b].kind,0),false);
    }
    return peak;
  }
  function place(v:Vehicle,c:TrafficLane,s:number){
    v.leg=1;v.s=s;v.pose=c.at(s,v.offset??0);v.reservation=c.id;v.reservationOffset=v.offset??0;
  }
  return {sim,network,connectors,west,east,south,westCross,southCross,vehicle,run,place};
}

test('opposing straight cars occupy the junction together instead of locking the whole corridor',()=>{
  const {sim,west,east,vehicle,run}=fixture();sim.vehicles=[vehicle(1,west),vehicle(2,east)];
  assert.equal(run(6),2);
});

test('three motorcycles can cross side by side in one formal lane',()=>{
  const {sim,west,vehicle,run}=fixture();sim.vehicles=[vehicle(1,west,'bike',5,-1.25),vehicle(2,west,'bike',5,0),vehicle(3,west,'bike',5,1.25)];
  assert.equal(run(6),3);
});

test('separated turning and straight bikes from one entrance can cross together',()=>{
  const {sim,connectors,west,vehicle,run}=fixture();
  const left=connectors.find(c=>c.incoming===west.incoming&&c.turn==='left')!;
  sim.vehicles=[vehicle(1,left,'bike',5,-1.4),vehicle(2,west,'bike',5,1.4)];
  assert.equal(run(6),2);
});

test('crossing movements are released after the local conflict, before the leader exits the junction',()=>{
  const {sim,west,south,westCross,southCross,vehicle,place}=fixture();
  const a=vehicle(1,west,'bike'),b=vehicle(2,south,'bike');
  const atlas=sim.engine.junctionReservations;
  place(a,west,westCross);place(b,south,southCross);
  assert.equal(atlas.conflicts(a,west,b,south),true);
  // The first bike has physically cleared the crossing but is still on its connector.
  place(a,west,west.total-.05);b.leg=0;b.s=sim.engine.network.lanes[south.incoming].total-3;b.pose=sim.engine.network.lanes[south.incoming].at(b.s);b.reservation=undefined;
  assert.equal(atlas.conflicts(a,west,b,south),false);
  sim.vehicles=[a,b];for(let i=0;i<5*30;i++){sim.step();assert.equal(bodiesOverlap(a.pose,a.kind,b.pose,b.kind,0),false);}
  assert.ok(b.leg!>=1);
});

test('different crossing times can be admitted; simultaneous times and stopped occupants cannot',()=>{
  const {sim,west,south,westCross,southCross,vehicle,place}=fixture();const atlas=sim.engine.junctionReservations;
  const a=vehicle(1,west,'bike',25),b=vehicle(2,south,'bike',5);
  place(b,south,southCross);b.speed=5;
  assert.equal(atlas.conflicts(a,west,b,south),false);
  place(a,west,westCross);a.speed=6;
  assert.equal(atlas.conflicts(a,west,b,south),true);
  b.speed=0;assert.equal(atlas.conflicts(a,west,b,south),true);
});

test('a stopped truck retains its conflict until moving clear; no expiry opens an occupied zone',()=>{
  const {sim,west,south,westCross,southCross,vehicle,place}=fixture();
  const truck=vehicle(1,west,'truck'),bike=vehicle(2,south,'bike',5);
  place(truck,west,westCross);truck.speed=truck.desiredSpeed=truck.targetSpeed=0;
  sim.vehicles=[truck,bike];
  for(let i=0;i<12*30;i++){sim.step();assert.equal(bodiesOverlap(truck.pose,truck.kind,bike.pose,bike.kind,0),false);}
  assert.equal(bike.leg,0);
});

test('a shared exit that has no free body space remains blocked',()=>{
  const {sim,west,vehicle}=fixture(),out=sim.engine.network.lanes[west.outgoing];
  const a=vehicle(1,west),truck:Vehicle={id:2,kind:'truck',speed:0,pose:out.at(3)};
  sim.vehicles=[a,truck];for(let i=0;i<5*30;i++)sim.step();
  assert.equal(a.leg,0);assert.equal(a.state,'exit-blocked');
});

test('warm geometry queries reuse cache and replay restores lateral reservations',()=>{
  const {sim,west,south,vehicle}=fixture();sim.vehicles=[vehicle(1,west,'bike',5,1),vehicle(2,south,'bike',5,-1)];
  const atlas=sim.engine.junctionReservations,a=sim.vehicles[0],b=sim.vehicles[1];
  atlas.conflicts(a,west,b,south);atlas.beginStep();for(let i=0;i<100;i++)atlas.conflicts(a,west,b,south);
  assert.equal(atlas.cacheMisses,0);
  for(let i=0;i<30;i++)sim.step();const saved=sim.snapshot();
  for(let i=0;i<6*30;i++)sim.step();const expected=sim.snapshot();sim.restore(saved);
  for(let i=0;i<6*30;i++)sim.step();assert.deepEqual(sim.snapshot(),expected);
});

test('identical translated junctions share footprint and pair geometry',async()=>{
  const {createJunctionLoad}=await import('../src/traffic-load'),sim=createJunctionLoad(40),atlas=sim.engine.junctionReservations;
  const [a,b,c,d]=sim.vehicles;
  for(const v of [a,b,c,d]){v.kind='car';v.offset=0;}
  const connector=(v:Vehicle)=>sim.engine.network.lanes[v.trip!.legs[1].lane];
  atlas.conflicts(a,connector(a),c,connector(c));const profiles=atlas.profileCount;
  atlas.beginStep();atlas.conflicts(b,connector(b),d,connector(d));
  assert.equal(atlas.cacheMisses,0);assert.equal(atlas.profileCount,profiles);
});

test('mixed saturated junction load never overlaps bodies while admitting multiple vehicles',async()=>{
  const {createJunctionLoad}=await import('../src/traffic-load'),sim=createJunctionLoad(20);
  const central=sim.engine.network.lanes[sim.vehicles[0].trip!.legs[1].lane].junction;let peak=0;
  for(let tick=0;tick<20*30;tick++){
    sim.step();let inside=0;
    for(let i=0;i<sim.vehicles.length;i++){
      const a=sim.vehicles[i],lane=sim.engine.network.lanes[a.trip!.legs[a.leg!].lane];if(lane.junction===central)inside++;
      for(let j=i+1;j<sim.vehicles.length;j++){const b=sim.vehicles[j];assert.equal(bodiesOverlap(a.pose,a.kind,b.pose,b.kind,0),false,`${a.id}/${b.id} at ${sim.time}`);}
    }
    peak=Math.max(peak,inside);
  }
  assert.ok(peak>=3,`only ${peak} vehicles crossed simultaneously`);
});
