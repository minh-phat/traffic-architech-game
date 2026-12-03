import { Simulation, World, pt, type VehicleKind } from './simulation';
import type { Trip } from './traffic-network';

/** Independent 150 km network: a load test, not a forced overfill of the city. */
export function createTrafficLoad(count=10000){
  const world=new World();
  for(let row=0;row<100;row++)world.roads.push({id:row+1,width:5,oneWay:true,points:[pt(row*15,0),pt(row*15,1500)]});
  const sim=new Simulation(world);sim.target=0;
  const lanes=sim.engine.network.lanes.filter(l=>l.type==='road');
  for(let i=0;i<count;i++){
    const lane=lanes[i%100],s=15+Math.floor(i/100)*12;
    const mix=(Math.floor(i/100)*7+i)%10;
    const kind:VehicleKind=mix<7?'bike':mix<9?'car':'truck';
    const trip:Trip={from:i%100,to:i%100+100,legs:[{lane:lane.id,start:0,end:lane.total}],distance:lane.total};
    const v=sim.engine.createVehicle(i+1,kind,trip);v.s=s;v.speed=6;v.pose=lane.at(s);sim.vehicles.push(v);
  }
  return sim;
}

/** 20 mixed vehicles per four-way junction; repeated round trips keep the load
 * alive. Direct road topology avoids O(roads²) construction intersection tests.
 * This is a stress fixture, not the residential spawning path used by the game. */
export function createJunctionLoad(count=10000){
  count=Math.max(1,Math.min(10000,count));
  const world=new World(),junctions=Math.ceil(count/20),arms:[[number,number],[number,number],[number,number],[number,number]]=[[45,0],[0,45],[-45,0],[0,-45]];
  for(let i=0;i<junctions;i++){
    const x=(i%25)*110,z=Math.floor(i/25)*110;
    for(let a=0;a<4;a++)world.roads.push({id:i*4+a+1,width:5,oneWay:false,points:[pt(x,z),pt(x+arms[a][0],z+arms[a][1])]});
  }
  const sim=new Simulation(world);sim.target=0;
  const network=sim.engine.network;
  const byRoad=new Map<number,number>();
  for(const c of network.lanes)if(c.type==='junction'&&c.turn==='straight')byRoad.set(network.lanes[c.incoming].road!.id,c.id);
  const routes=new Map<number,Trip>();
  for(let i=0;i<count;i++){
    const junction=i%junctions,order=Math.floor(i/junctions),arm=order%4,row=Math.floor(order/4),road=junction*4+arm+1;
    let trip=routes.get(road);
    if(!trip){
      const legs:Trip['legs']=[];let c=network.lanes[byRoad.get(road)!];
      for(let lap=0;lap<24;lap++){
        const incoming=network.lanes[c.incoming],out=network.lanes[c.outgoing],turn=network.lanes[out.next[0]];
        for(const lane of [incoming,c,out,turn])legs.push({lane:lane.id,start:0,end:lane.total});
        c=network.lanes[byRoad.get(network.lanes[turn.outgoing].road!.id)!];
      }
      trip={from:road,to:road,legs,distance:legs.reduce((n,l)=>n+l.end-l.start,0)};routes.set(road,trip);
    }
    const mix=(order*7+junction)%10,kind:VehicleKind=mix<7?'bike':mix<9?'car':'truck';
    const v=sim.engine.createVehicle(i+1,kind,trip),lane=network.lanes[trip.legs[0].lane];
    v.s=lane.total-4-row*7.3;v.speed=3.5;v.offset=v.targetOffset=kind==='bike'?(row%2?1.2:-1.2):0;v.pose=lane.at(v.s,v.offset);
    sim.vehicles.push(v);
  }
  return sim;
}
