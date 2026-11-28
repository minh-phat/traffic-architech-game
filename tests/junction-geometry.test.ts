import test from 'node:test';
import assert from 'node:assert/strict';
import { junctionCorners, insideCorner, cornerClearance } from '../src/junction-geometry';
import { World, Simulation, planRoute, pt, SPECS, type Vehicle } from '../src/simulation';

test('a four-way intersection gains four tangent, rounded pavement corners',()=>{
  const world=new World();world.addRoad([pt(-40,0),pt(40,0)],5);world.addRoad([pt(0,-40),pt(0,40)],5);
  const corners=junctionCorners(world);
  assert.equal(corners.length,4);
  const corner=corners.find(c=>insideCorner(pt(5.25,5.25),c))!;
  assert.ok(corner,'the sharp inside corner must become drivable pavement');
  assert.ok(cornerClearance(pt(5.25,5.25),corner)>.6);
  assert.ok(!corners.some(c=>insideCorner(pt(6.5,6.5),c)),'the surrounding block remains outside the road');
  const first=corner.arc[0],last=corner.arc.at(-1)!;
  assert.ok(Math.abs(first.z-5)<1e-8||Math.abs(first.x-5)<1e-8);
  assert.ok(Math.abs(last.z-5)<1e-8||Math.abs(last.x-5)<1e-8);
});

test('fillets handle angled and unequal-width arms, but keep bridges and roundabout islands separate',()=>{
  const world=new World();world.addRoad([pt(-40,0),pt(0,0)],4);world.addRoad([pt(0,0),pt(25,35)],6);
  assert.equal(junctionCorners(world).length,1);
  assert.ok(junctionCorners(world)[0].arc.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.z)));
  const bridge=new World();bridge.addRoad([pt(-40,0),pt(0,0)],5);bridge.addRoad([pt(0,0,6),pt(0,40,6)],5);
  assert.equal(junctionCorners(bridge).length,0);
  const straight=new World();straight.addRoad([pt(-40,0),pt(0,0)]);straight.addRoad([pt(0,0),pt(40,0)]);
  assert.equal(junctionCorners(straight).length,0);
  const circle=new World();circle.addRoad([pt(-40,0),pt(40,0)]);circle.addRoad([pt(0,-40),pt(0,40)]);circle.roundabout(pt(0,0));
  assert.equal(junctionCorners(circle).length,0);
});

test('trucks clear left and right bends on narrow and normal streets without getting stuck',()=>{
  for(const crossing of [false,true])for(const width of [3,4,5])for(const side of ['right','left'] as const)for(const turn of [-1,1]){
    const world=new World();world.setDrivingSide(side);
    world.addRoad([pt(-50,0),pt(0,0)],width);world.addRoad([pt(0,0),pt(0,turn*50)],width);
    if(crossing){world.addRoad([pt(0,0),pt(50,0)],width);world.addRoad([pt(0,0),pt(0,-turn*50)],width);}
    const from={id:500,x:-35,z:side==='right'?12:-12,angle:side==='right'?Math.PI:0,kind:0};
    const to={id:501,x:side==='right'?-12*turn:12*turn,z:turn*35,angle:side==='right'?Math.PI/2*turn:-Math.PI/2*turn,kind:0};
    const route=planRoute(world,from,to,{kind:'truck'})!;assert.ok(route);
    const s=route.departureLength+2;
    const truck:Vehicle={id:1,kind:'truck',route,s,offset:0,targetOffset:0,speed:3,pose:route.at(s),waiting:0,age:0,arrived:false,blocked:false,decision:0};
    const sim=new Simulation(world,()=>.5);sim.target=0;sim.vehicles=[truck];
    const corners=junctionCorners(world);
    for(let i=0;i<35*60&&!truck.arrived;i++){
      sim.step();
      if(i%15===0&&Math.abs(truck.pose.x)<18&&Math.abs(truck.pose.z)<18){
        const spec=SPECS.truck,p=truck.pose;
        for(const longitudinal of [-.5,-.25,0,.25,.5])for(const lateral of [-.5,0,.5]){
          const sample=pt(p.x+Math.sin(p.angle)*spec.length*longitudinal+Math.cos(p.angle)*spec.width*lateral,
            p.z+Math.cos(p.angle)*spec.length*longitudinal-Math.sin(p.angle)*spec.width*lateral);
          const nearest=world.nearest(sample)!;
          assert.ok(nearest.distance<=nearest.road.width+.08||corners.some(c=>insideCorner(sample,c)),
            `Truck body left pavement: width=${width}, side=${side}, turn=${turn}, x=${sample.x}, z=${sample.z}`);
        }
      }
    }
    assert.ok(truck.s>route.total-route.arrivalLength-3,
      `Truck stuck: width=${width}, side=${side}, turn=${turn}, s=${truck.s.toFixed(1)}, ${truck.reason}`);
  }
});


test('a wide truck turn still registers its signal and stops outside the rounded junction',()=>{
  const world=new World();world.addRoad([pt(-60,0),pt(60,0)],4);world.addRoad([pt(0,-60),pt(0,60)],4);
  world.lights=[{x:0,z:0,offset:0,phases:[{duration:60,horizontal:'red',vertical:'red'}]}];
  const route=planRoute(world,{id:1,x:-45,z:12,kind:0,angle:Math.PI},{id:2,x:-12,z:45,kind:0,angle:Math.PI/2},{kind:'truck'})!;
  assert.equal(route.movements.length,1);
  assert.equal(route.signals.length,1);
  const s=Math.max(route.departureLength+1,route.signals[0].s-10);
  const truck:Vehicle={id:1,kind:'truck',route,s,offset:0,targetOffset:0,speed:0,pose:route.at(s),waiting:0,age:0,arrived:false,blocked:false,decision:0};
  const sim=new Simulation(world,()=>.5);sim.target=0;sim.vehicles=[truck];
  for(let i=0;i<10*60;i++)sim.step();
  assert.equal(truck.state,'red-light');
  assert.ok(truck.s+SPECS.truck.length/2<=route.signals[0].s+.1);
});
