import test from 'node:test';
import assert from 'node:assert/strict';
import { Route, pt, type Vehicle } from '../src/simulation';
import { trafficAwareness } from '../src/traffic-awareness';
import { defaultObservationProfiles } from '../src/vehicle-observation';

function vehicle(id:number,x:number,z:number,angle=0,y=0):Vehicle{
  const route=new Route([{...pt(x,z,y),width:5},{...pt(x+Math.sin(angle)*80,z+Math.cos(angle)*80,y),width:5}],[]);
  return {id,route,pose:{x,y,z,angle},s:0,kind:'car',speed:4,offset:0,targetOffset:0,waiting:0,age:0,arrived:false,blocked:false,decision:0};
}
const ids=(vehicles:Vehicle[])=>trafficAwareness(vehicles,defaultObservationProfiles()).get(1)!.front.map(v=>v.id);

test('awareness includes crossing approaches and a rear follower for manoeuvre checks',()=>{
  const a=vehicle(1,0,0),cross=vehicle(2,-10,10,Math.PI/2),rear=vehicle(3,0,-7);
  const result=trafficAwareness([a,cross,rear],defaultObservationProfiles()).get(1)!;
  assert.ok(result.front.some(v=>v.id===2));
  assert.ok(result.rear.some(v=>v.id===3));
});
test('awareness keeps adjacent traffic for detours and rejects other levels and inactive vehicles',()=>{
  const a=vehicle(1,0,0),parallel=vehicle(2,12,8),bridge=vehicle(3,0,8,0,6),garage=vehicle(4,0,8),arrived=vehicle(5,0,10);
  garage.inGarage=true;arrived.arrived=true;
  const seen=trafficAwareness([a,parallel,bridge,garage,arrived],defaultObservationProfiles()).get(1)!.front;
  assert.deepEqual(seen.map(v=>v.id),[2]);
  assert.equal(seen[0].relation,'adjacent');
});
test('awareness rebuilds after motion and detects a blocker around a bend',()=>{
  const a=vehicle(1,0,0),blocker=vehicle(2,8,12);
  a.route=new Route([pt(0,0),pt(0,12),pt(12,12),pt(30,12)].map(p=>({...p,width:5})),[]);
  assert.ok(ids([a,blocker]).includes(2));
  blocker.pose.x=100;
  blocker.route=vehicle(2,100,12).route;
  assert.deepEqual(ids([a,blocker]),[]);
});

test('data awareness retains the geometric candidate set needed by steering avoidance',async()=>{
  const { observationContext, prepareObservationContext, observeInContext }=await import('../src/vehicle-perception');
  const cars=[vehicle(1,0,0),...Array.from({length:80},(_,i)=>vehicle(i+2,(i%9-4)*5,(Math.floor(i/9)-3)*5,i*.4))];
  const profiles=defaultObservationProfiles(),context=observationContext(cars);
  prepareObservationContext(context);
  const actual=trafficAwareness(cars,profiles);
  for(const v of cars){
    const expected=observeInContext(v,profiles[v.kind],context);
    for(const side of ['front','rear'] as const)
      assert.deepEqual(actual.get(v.id)![side].map(o=>o.id),expected[side].map(o=>o.id));
  }
});
