import type { Vehicle } from './simulation';
import type { VehicleObservations } from './vehicle-perception';

export const AI_REASONS = { following: 1, steering: 2, junction: 4, exit: 8, collision: 16 } as const;
const labels = [
  [AI_REASONS.following, 'Tính tốc độ an toàn / giữ khoảng cách'],
  [AI_REASONS.steering, 'Kiểm tra khoảng trống để đánh lái / vượt'],
  [AI_REASONS.junction, 'Nhường quyền đi qua giao lộ'],
  [AI_REASONS.exit, 'Kiểm tra chỗ trống ở lối ra giao lộ'],
  [AI_REASONS.collision, 'Chặn chuyển động có nguy cơ va chạm'],
] as const;

/** Called only where another vehicle participates in an actual AI check. */
export function recordAwareness(vehicle: Vehicle, id: number, flags: number) {
  const entries = vehicle.aiAwareness ??= [];
  for (let i = 0; i < entries.length; i += 2) {
    if (entries[i] === id) { entries[i + 1] |= flags; return; }
  }
  entries.push(id, flags);
}

export function aiAwareness(observer: Vehicle, vehicles: Vehicle[]) {
  const byId = new Map(vehicles.filter(v => !v.arrived && !v.inGarage).map(v => [v.id, v]));
  const entries = observer.aiAwareness ?? [];
  const result = [];
  for (let i = 0; i < entries.length; i += 2) {
    const target = byId.get(entries[i]);
    if (!target || target.id === observer.id) continue;
    const dx = target.pose.x - observer.pose.x, dz = target.pose.z - observer.pose.z;
    result.push({ id: target.id, kind: target.kind, distance: Math.hypot(dx, dz),
      rear: dx * Math.sin(observer.pose.angle) + dz * Math.cos(observer.pose.angle) < 0,
      reasons: labels.filter(([flag]) => entries[i + 1] & flag).map(([, label]) => label),
    });
  }
  return result.sort((a, b) => a.distance - b.distance || a.id - b.id);
}

/** Reuse the directional marker renderer with AI targets instead of sight rays. */
export function aiAwarenessLinks(observer: Vehicle, vehicles: Vehicle[]): VehicleObservations {
  const result: VehicleObservations = { front: [], rear: [] };
  for (const target of aiAwareness(observer, vehicles)) {
    result[target.rear ? 'rear' : 'front'].push({ ...target, sampleIndex: 0 });
  }
  return result;
}
