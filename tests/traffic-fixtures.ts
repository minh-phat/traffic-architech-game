import { Simulation, World, pt, type VehicleKind } from '../src/simulation';
import type { Trip } from '../src/traffic-network';

export function straight(width=5,length=250){
  const world=new World();world.addRoad([pt(0,0),pt(0,length)],width,true);
  const sim=new Simulation(world);sim.target=0;
  const lane=sim.engine.network.lanes.find(l=>l.type==='road')!;
  const trip:Trip={from:1,to:2,legs:[{lane:lane.id,start:0,end:lane.total}],distance:lane.total};
  function vehicle(id:number,kind:VehicleKind,s:number,offset=0,speed=0){const v=sim.engine.createVehicle(id,kind,trip);v.s=s;v.offset=v.targetOffset=offset;v.speed=speed;v.pose=lane.at(s,offset);return v;}
  return {world,sim,lane,trip,vehicle};
}
