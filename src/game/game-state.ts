import type { VehicleDiagnostics } from '../vehicle-diagnostics';
import type { DrivingSide, Road, VehicleKind } from '../simulation';
import { defaultObservationProfiles, type ObservationProfiles, type ObservationSector } from '../vehicle-observation';
import type { aiAwareness } from '../vehicle-ai-awareness';
import type { VehicleMotionState } from '../vehicle-motion';

export const tools = [
  { id: 'select', icon: 'mouse-pointer-2', name: 'Khám phá', key: '1' },
  { id: 'road', icon: 'route', name: 'Đường thẳng', key: '2' },
  { id: 'curve', icon: 'spline', name: 'Đường cong', key: '3' },
  { id: 'bridge', icon: 'waypoints', name: 'Cầu vượt', key: '4' },
  { id: 'roundabout', icon: 'rotate-cw', name: 'Vòng xoay', key: '5' },
  { id: 'house', icon: 'house', name: 'Nhà ở', key: '6' },
  { id: 'light', icon: 'traffic-cone', name: 'Đèn tín hiệu', key: '7' },
  { id: 'delete', icon: 'eraser', name: 'Tháo dỡ', key: '8' },
] as const;
export type Tool = typeof tools[number]['id'];
export const vehicleNames: Record<VehicleKind, string> = { bike: 'Xe máy', car: 'Xe con', truck: 'Xe tải' };
export const hints: Record<Tool, string> = {
  select: 'Bấm đường để chỉnh bề rộng. Kéo chuột trái để xoay góc nhìn. Giữ Shift khi kéo để di chuyển.',
  road: 'Bấm điểm đầu và điểm cuối. Đường tự nối vào đoạn đường gần nhất.',
  curve: 'Bấm điểm đầu, điểm cuối, rồi đặt điểm uốn để tạo đường cong.',
  bridge: 'Bấm hai đầu cầu. Nhịp cầu nâng lên, hai đầu nối với đường ở mặt đất.',
  roundabout: 'Bấm một giao lộ để thay bằng vòng xoay. Đường đi theo một chiều quanh đảo.',
  house: 'Bấm cạnh đường để xây nhà. Chừa ít nhất 4 m từ mép đường cho lối ra vào.',
  light: 'Bấm một giao lộ mặt đất để đặt hoặc gỡ đèn tín hiệu.',
  delete: 'Bấm ngôi nhà, đèn hoặc đoạn đường cần tháo dỡ. Có thể hoàn tác bằng Ctrl+Z.',
};
export type Inspector = { name: string; motion: VehicleMotionState; acceleration: string; details: string; blockage: string; awareness: ReturnType<typeof aiAwareness>; awarenessReady: boolean; diagnostics: VehicleDiagnostics|null; };
export type GameState = {
  fps: number | null; ready: boolean; error: string | null; tab: 'build' | 'traffic'; tool: Tool;
  helpOpen: boolean; width: number; bridgeHeight: number; roundRadius: number;
  selectedRoad: number | null; roadPriority: number; roadControl: NonNullable<Road['control']>;
  junctionMode: NonNullable<Road['junctionMode']>; roadSpeed:number; roadNoPassing:boolean; roadBanTrucks:boolean; roadTurns:'all'|'straight'|'left'|'right'; selectedVehicleId: number | null; inspector: Inspector | null;
  drivingSide: DrivingSide; signalPlan: 'shared' | 'protected'; density: number;
  types: Record<VehicleKind, boolean>; observationKind: VehicleKind; observationProfiles: ObservationProfiles;
  showObservation: boolean; debug: boolean; rotateCamera: boolean; night: boolean;
  paused: boolean; speed: number; banner: string; toast: string; saveStatus: string;
  timeline: { start: number; end: number; time: number; };
  stats: { vehicles: number; roads: number; houses: number; flow: number; completed: number; clock: string; };
};
export function initialGameState(): GameState {
  return {
    fps: null, ready: false, error: null, tab: 'build', tool: 'select', helpOpen: false,
    width: 5, bridgeHeight: 6, roundRadius: 12, selectedRoad: null, roadPriority: 0,
    roadControl: 'none', junctionMode: 'priority', roadSpeed:0, roadNoPassing:false,roadBanTrucks:false,roadTurns:'all', selectedVehicleId: null, inspector: null,
    drivingSide: 'right', signalPlan: 'shared', density: 50, types: { bike: true, car: true, truck: true },
    observationKind: 'bike', observationProfiles: defaultObservationProfiles(), showObservation: true,
    debug: false, rotateCamera: true, night: false, paused: false, speed: 1,
    banner: '', toast: '', saveStatus: 'Tự do xây dựng. Tự do khám phá.',
    timeline: { start: 0, end: 0, time: 0 },
    stats: { vehicles: 0, roads: 0, houses: 0, flow: 100, completed: 0, clock: '08:00' },
  };
}

/** Immutable snapshots let React subscribe without rendering at WebGL frame rate. */
export function createGameStore() {
  let state = initialGameState();
  const serverSnapshot = state;
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => state,
    getServerSnapshot: () => serverSnapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    patch(patch: Partial<GameState>) {
      state = { ...state, ...patch };
      listeners.forEach(listener => listener());
    },
  };
}
export type GameStore = ReturnType<typeof createGameStore>;
export type CameraAction = 'rotate' | 'left' | 'right' | 'up' | 'down' | 'home' | 'region' | 'top' | 'in' | 'out';
export type GameAction =
  | { type: 'tool'; value: Tool; }
  | { type: 'tab'; value: GameState['tab']; }
  | { type: 'help'; value: boolean; }
  | { type: 'width' | 'bridgeHeight' | 'roundRadius' | 'density' | 'speed' | 'timeline' | 'roadPriority' | 'roadSpeed'; value: number; }
  | { type: 'roadControl'; value: GameState['roadControl']; }
  | { type:'roadNoPassing'|'roadBanTrucks'; value:boolean; }
  | { type:'roadTurns'; value:GameState['roadTurns']; }
  | { type: 'junctionMode'; value: GameState['junctionMode']; }
  | { type: 'drivingSide'; value: DrivingSide; }
  | { type: 'signalPlan'; value: GameState['signalPlan']; }
  | { type: 'observationKind'; value: VehicleKind; }
  | { type: 'observation'; side: 'front' | 'rear'; field: keyof ObservationSector; value: number; }
  | { type: 'vehicleKind'; kind: VehicleKind; value: boolean; }
  | { type: 'showObservation' | 'debug'; value: boolean; }
  | { type: 'camera'; value: CameraAction; }
  | { type: 'pause' | 'rewind' | 'latest' | 'night' | 'save' | 'load' | 'undo' | 'cancel' | 'applyRoad' | 'clearVehicle' | 'resetObservation' | 'exportDiagnostics'; }
  | { type: 'pointerDown' | 'pointerMove' | 'pointerUp'; x: number; y: number; button: number; buttons: number; pointerType: string; };
export type GameProps = { state: GameState; send: (action: GameAction) => void; };
export const formatTime = (time: number) => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
