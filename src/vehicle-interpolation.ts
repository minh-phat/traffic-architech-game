import type { Pose, Vehicle } from './simulation';

type Frame = { at: number; indices: Map<number, number>; poses: Float64Array };

/** A short presentation buffer absorbs worker delivery jitter without extrapolating traffic. */
export class VehicleInterpolation {
  private frames: Frame[] = [];
  private simulationTime = NaN;
  private displayed = new Map<number, Pose>();
  readonly delayMs = 100;

  update(vehicles: Vehicle[], time: number, snap: boolean, now = performance.now()) {
    if (snap || time < this.simulationTime) this.reset();
    if (time !== this.simulationTime) {
      const indices = new Map<number, number>();
      const poses = new Float64Array(vehicles.length * 4);
      vehicles.forEach((vehicle, index) => {
        indices.set(vehicle.id, index * 4);
        const offset = index * 4;
        poses[offset] = vehicle.pose.x;
        poses[offset + 1] = vehicle.pose.y;
        poses[offset + 2] = vehicle.pose.z;
        poses[offset + 3] = vehicle.pose.angle;
      });
      this.frames.push({ at: now, indices, poses });
      this.simulationTime = time;
    }
    const target = now - this.delayMs;
    while (this.frames.length > 2 && this.frames[1].at <= target) this.frames.shift();
    const first = this.frames[0], second = this.frames[1] ?? first;
    const alpha = first === second ? 1 : Math.max(0, Math.min(1, (target - first.at) / (second.at - first.at)));
    for (const vehicle of vehicles) {
      let pose = this.displayed.get(vehicle.id);
      if (!pose) { pose = { ...vehicle.pose }; this.displayed.set(vehicle.id, pose); }
      const a = first.indices.get(vehicle.id), b = second.indices.get(vehicle.id);
      if (a === undefined || b === undefined) { Object.assign(pose, vehicle.pose); continue; }
      pose.x = first.poses[a] + (second.poses[b] - first.poses[a]) * alpha;
      pose.y = first.poses[a + 1] + (second.poses[b + 1] - first.poses[a + 1]) * alpha;
      pose.z = first.poses[a + 2] + (second.poses[b + 2] - first.poses[a + 2]) * alpha;
      const angle = second.poses[b + 3] - first.poses[a + 3];
      pose.angle = first.poses[a + 3] + Math.atan2(Math.sin(angle), Math.cos(angle)) * alpha;
    }
    const latest = this.frames.at(-1)!;
    for (const id of this.displayed.keys()) if (!latest.indices.has(id)) this.displayed.delete(id);
  }

  get(vehicle: Vehicle) { return this.displayed.get(vehicle.id) ?? vehicle.pose; }

  reset() {
    this.frames = [];
    this.displayed.clear();
    this.simulationTime = NaN;
  }
}
