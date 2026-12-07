import { SPECS, type Pose, type Simulation, type Vehicle } from './simulation';
import { clamp, type TrafficLane } from './traffic-network';
import { AI_REASONS } from './vehicle-ai-awareness';

export const STOP_CAUSES = ['none', 'corridor', 'red-light', 'yielding', 'stop-sign', 'exit-blocked', 'body-collision', 'route-end'] as const;
export const stopLabels: Record<string,string> = {
  none:'Xe đang di chuyển hoặc chưa ghi nhận giới hạn dừng.',
  corridor:'Hành lang phía trước không cho phép tiến thêm an toàn.',
  'red-light':'Đang chờ đèn tín hiệu.', yielding:'Đang nhường xe có quyền ưu tiên.',
  'stop-sign':'Đang dừng theo biển STOP.', 'exit-blocked':'Lối ra giao lộ chưa đủ chỗ cho thân xe.',
  'body-collision':'Bước di chuyển bị chặn vì thân xe có nguy cơ va chạm.',
  'route-end':'Đã tới giới hạn cuối hành trình.', unknown:'Chưa có dữ liệu quyết định của bước mô phỏng.',
};

/** This same predicate controls the driver and explains its restrictions. */
export function passingRestrictionMask(v:Vehicle,lane:TrafficLane,remaining:number):number {
  return (lane.type!=='road'?1:0)|(lane.curvature>=.12?2:0)|(lane.road?.roundabout?4:0)|
    (lane.road?.noPassing?8:0)|(remaining<=Math.max(12,v.speed*2)?16:0)|(!((v.s??0)>8||v.leg===1)?32:0);
}
const restrictionLabels=[
  'Đoạn hiện tại không phải đường thường (đang ở giao lộ hoặc lối vào/ra nhà).',
  'Đường cong quá mức cho phép vượt.', 'Đang trong vòng xoay.', 'Đoạn đường cấm vượt.',
  'Quá gần cuối đoạn đường để bắt đầu tránh / vượt.', 'Chưa qua đủ khoảng đầu đoạn đường.',
];
export function passingRestrictions(v:Vehicle,lane:TrafficLane,remaining:number):string[] {
  const mask=passingRestrictionMask(v,lane,remaining);
  return restrictionLabels.filter((_,index)=>mask&(1<<index));
}

export type TrajectoryPoint=Pose&{distance:number;laneId:number;reserved:boolean};
export function vehicleDiagnostics(sim:Simulation,v:Vehicle) {
  const trip=v.trip,leg=v.leg??0,current=trip?.legs[leg],lane=current?sim.engine.network.lanes[current.lane]:undefined;
  const remaining=current?Math.max(0,current.end-(v.s??current.start)):null;
  const restrictions=lane?passingRestrictions(v,lane,remaining!):['Chưa có hành trình.'];
  const code=v.stopCause===undefined?'unknown':STOP_CAUSES[v.stopCause]??'unknown';
  let blockerId=v.blockerId;
  const flags=code==='body-collision'?AI_REASONS.collision:code==='exit-blocked'?AI_REASONS.exit:0;
  if(flags)for(let i=0;i<(v.aiAwareness?.length??0);i+=2){
    if(v.aiAwareness![i+1]&flags){blockerId=v.aiAwareness![i];break;}
  }
  const blocker=sim.vehicles.find(o=>o.id===blockerId&&!o.arrived&&!o.inGarage);
  const points:TrajectoryPoint[]=[];
  // Geometric route preview only: never clone/step the fleet or search for a route.
  // Bound both samples and leg visits, including zero-length legs.
  if(trip&&lane){
    points.push({...v.pose,distance:0,laneId:lane.id,reserved:lane.id===v.reservation});
    let travelled=0,offset=v.offset??0;
    for(let i=leg;i<trip.legs.length&&i<leg+64&&travelled<60&&points.length<128;i++){
      const part=trip.legs[i],road=sim.engine.network.lanes[part.lane];if(!road)break;
      const start=i===leg?(v.s??part.start):part.start,end=part.end;
      for(let s=start; s<end-1e-6&&travelled<60&&points.length<128;){
        const ds=Math.min(1,end-s,60-travelled);s+=ds;travelled+=ds;
        const bound=Math.max(0,(road.width-SPECS[v.kind].width)/2-.18);
        const desired=clamp(v.reservation!==undefined?(v.reservationOffset??offset):(v.targetOffset??offset),-bound,bound);
        // Display the intended lateral transition as a function of route distance.
        offset+=clamp(desired-offset,-SPECS[v.kind].lateralSpeed*ds/Math.max(2,v.speed),SPECS[v.kind].lateralSpeed*ds/Math.max(2,v.speed));
        offset=clamp(offset,-bound,bound);
        points.push({...road.at(s,offset),distance:travelled,laneId:road.id,reserved:road.id===v.reservation});
      }
    }
  }
  let obstacle=null;
  if(blocker){
    const dx=blocker.pose.x-v.pose.x,dz=blocker.pose.z-v.pose.z,fx=Math.sin(v.pose.angle),fz=Math.cos(v.pose.angle);
    const dot=Math.cos(blocker.pose.angle-v.pose.angle),cross=Math.sin(blocker.pose.angle-v.pose.angle),spec=SPECS[blocker.kind];
    const longitudinal=dx*fx+dz*fz;
    obstacle={id:blocker.id,kind:blocker.kind,pose:{...blocker.pose},speedMps:blocker.speed,
      centerDistanceM:Math.hypot(dx,dz),longitudinalM:longitudinal,lateralM:dx*fz-dz*fx,
      safetyGapM:longitudinal-spec.length/2*Math.abs(dot)-spec.width/2*Math.abs(cross)-SPECS[v.kind].length/2-.45,
      treatedAsStationary:dot<=.85};
  }
  return {schemaVersion:1,simulationTime:sim.time,vehicleId:v.id,kind:v.kind,pose:{...v.pose},
    state:v.state??null,speedMps:v.speed,targetSpeedMps:v.targetSpeed??null,commandedSpeedMps:v.commandedSpeed??null,
    stop:{code,label:stopLabels[code],stationary:v.speed<.08,blockerId:blockerId??null},
    lane:lane?{id:lane.id,type:lane.type,remainingM:remaining,widthM:lane.width}:null,
    reservation:{laneId:v.reservation??null,offsetM:v.reservationOffset??null,locked:v.reservation!==undefined},
    lateral:{currentM:v.offset??0,targetM:v.targetOffset??0},
    avoidance:{eligible:restrictions.length===0,restrictions,requiresForwardMotion:true},
    blocker:obstacle,awareness:v.aiAwareness?.slice()??[],
    trajectory:{kind:'geometric-route-preview',horizonM:60,points,includesFutureTraffic:false},
  };
}
export type VehicleDiagnostics=ReturnType<typeof vehicleDiagnostics>;
