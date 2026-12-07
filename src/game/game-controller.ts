import { aiAwareness } from '../vehicle-ai-awareness';
import { TrafficRuntime } from './traffic-runtime';
import { TRAFFIC_LABELS } from '../traffic-network';
import { cityWorld } from '../city-world';
import { insideMap } from '../map-config';
import { CityScene } from '../scene';
import { Timeline } from '../timeline';
import { Simulation, pt, curve, dist, sampled, protectedSignalPhases, type Point } from '../simulation';
import { readObservationProfiles, defaultObservationProfiles } from '../vehicle-observation';
import { vehicleMotionState } from '../vehicle-motion';
import { hints, tools, vehicleNames, type GameAction, type GameStore, type Inspector, type Tool } from './game-state';

const cityStorageKey = 'pho-flow-city-v1';
const observationStorageKey = 'pho-flow-observation-v1';

/** Owns the mutable simulation and WebGL resources. UI is published as immutable snapshots. */
export function createGameController(canvas: HTMLCanvasElement, container: HTMLElement, store: GameStore) {
  const world = cityWorld();
  const sim = new Simulation(world);
  const timeline = new Timeline(sim);
  const scene = new CityScene(canvas, container);
  const runtime = new TrafficRuntime(sim, () => timeline.record());
  let anchors: Point[] = [], hover: Point | null = null;
  const history: string[] = [];
  let dirty = false, disposed = false, animationFrame = 0, toastTimer = 0;
  let last = performance.now(), statsClock = 0, uiClock = 0;
  let fpsStartedAt: number | null = null, fpsFrames = 0;
  let down = { x: 0, y: 0 }, dragged = false;
  const state = store.getSnapshot;
  const patch = store.patch;
  let mapStats: { roads: number; houses: number } | null = null;

  function toast(message: string) {
    window.clearTimeout(toastTimer);
    patch({ toast: message });
    toastTimer = window.setTimeout(() => patch({ toast: '' }), 4000);
  }
  function clearVehicle() {
    scene.selectedVehicleId = null;
    patch({ selectedVehicleId: null, inspector: null });
  }
  function inspector(): Inspector | null {
    const vehicle = sim.vehicles.find(v => v.id === scene.selectedVehicleId);
    if (!vehicle) return null;
    const acceleration = Number((vehicle.acceleration ?? 0).toFixed(2));
    return {
      name: `${vehicleNames[vehicle.kind]} #${vehicle.id}`,
      awareness: aiAwareness(vehicle, sim.vehicles),
      awarenessReady: vehicle.aiAwareness !== undefined,
      diagnostics: scene.trajectoryGuide.diagnostics?.vehicleId===vehicle.id?scene.trajectoryGuide.diagnostics:null,
      motion: vehicleMotionState(vehicle),
      acceleration: `Gia tốc: ${acceleration > 0 ? '+' : ''}${acceleration.toFixed(2)} m/s²`,
      details: `${Math.round(vehicle.speed*3.6)} km/h · ${TRAFFIC_LABELS[vehicle.state??'driving']} · Nhà #${vehicle.trip?.from??'—'} → #${vehicle.trip?.to??'—'} · Còn ${Math.ceil(Math.max(0,(vehicle.trip?.distance??0)-(vehicle.travelled??0)))} m`,
      blockage: vehicle.blockerId?`Đang giữ khoảng cách với xe #${vehicle.blockerId}`:'',
    };
  }
  function publish(includeStats = false) {
    // Construction changes these totals; moving vehicles do not. Avoid scanning
    // every house against the regional road network twice per second.
    if (includeStats && !mapStats) mapStats = {
      roads: Math.round(world.roads.reduce((total, road) => total + road.points.slice(1).reduce((sum, p, i) => sum + dist(p, road.points[i]), 0), 0)),
      houses: world.houses.filter(h => { const q = world.nearest(pt(h.x, h.z)); return q && q.distance < 26; }).length,
    };
    const selected = inspector();
    const minutes = Math.floor(sim.time / 3) + 480;
    patch({
      paused: sim.paused, selectedVehicleId: selected ? scene.selectedVehicleId : null, inspector: selected,
      timeline: { start: timeline.start, end: Math.max(timeline.end, sim.time), time: sim.time },
      ...(includeStats ? {
        stats: {
          vehicles: sim.vehicles.length,
          roads: mapStats!.roads,
          houses: mapStats!.houses,
          flow: sim.vehicles.length ? Math.round(sim.vehicles.filter(v => v.speed > .5).length / sim.vehicles.length * 100) : 100,
          completed: sim.completed,
          clock: `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`,
        }
      } : {}),
    });
  }
  function selectVehicle(id: number) {
    scene.selectedVehicleId = id;
    scene.preview([], state().width);
    const vehicle = sim.vehicles.find(v => v.id === id);
    patch({ selectedRoad: null, observationKind: vehicle?.kind ?? state().observationKind });
    publish();
  }
  function checkpoint() {
    history.push(world.serialize());
    if (history.length > 25) history.shift();
  }
  function updateBanner() {
    const { tool } = state();
    patch({
      banner: tool === 'select' ? '' : tool === 'curve'
        ? ['Chọn điểm bắt đầu', 'Chọn điểm kết thúc', 'Di chuyển để uốn đường · Bấm để xây'][anchors.length]
        : ['road', 'bridge'].includes(tool) ? (anchors.length ? 'Chọn điểm kết thúc · Bấm để xây' : 'Chọn điểm bắt đầu') : hints[tool]
    });
  }
  function setTool(tool: Tool) {
    clearVehicle();
    anchors = [];
    patch({ tool, selectedRoad: null });
    scene.preview([], state().width);
    scene.setCameraInteraction(state().rotateCamera, tool === 'select');
    updateBanner();
  }
  function changed(message: string) {
    mapStats = null;
    clearVehicle();
    sim.world=world; sim.reset(); timeline.reset(); runtime.restore(); scene.rebuild(world);
    dirty = true; anchors = [];
    patch({ drivingSide: world.drivingSide, signalPlan: world.lights.some(l => l.phases) ? 'protected' : 'shared', saveStatus: 'Có thay đổi chưa lưu' });
    scene.preview([], state().width);
    updateBanner(); publish(true); toast(message);
  }
  function undo() {
    const saved = history.pop();
    if (!saved) { toast('Chưa có thay đổi để hoàn tác.'); return; }
    world.restore(saved); changed('Đã hoàn tác thay đổi gần nhất.');
  }
  function getPath(p: Point) {
    const { tool, bridgeHeight } = state();
    if (!anchors.length) return [p];
    if (tool === 'curve' && anchors.length === 2) return curve(anchors[0], p, anchors[1]);
    if (tool === 'bridge') {
      const a = anchors[0];
      return Array.from({ length: 49 }, (_, i) => { const t = i / 48; return { x: a.x + (p.x - a.x) * t, z: a.z + (p.z - a.z) * t, y: a.y + (p.y - a.y) * t + Math.sin(t * Math.PI) * bridgeHeight }; });
    }
    return [anchors[0], p];
  }
  function preview(p: Point) {
    const { tool, width, roundRadius } = state();
    if (['road', 'curve', 'bridge'].includes(tool)) scene.preview(getPath(tool === 'curve' && anchors.length === 2 ? p : world.snap(p)), width);
    else if (tool === 'roundabout') scene.preview(Array.from({ length: 65 }, (_, i) => pt(p.x + Math.cos(i / 64 * Math.PI * 2) * roundRadius, p.z + Math.sin(i / 64 * Math.PI * 2) * roundRadius)), width / 2);
    else scene.preview([p], width);
  }
  function clickMap(p: Point) {
    const { tool, width, bridgeHeight, roundRadius, signalPlan } = state();
    if (!insideMap(p.x, p.z)) { toast('Hãy xây dựng bên trong khu đất.'); return; }
    if (tool === 'select') {
      const q = world.nearest(p);
      if (q && q.distance < q.road.width + 2) {
        patch({ selectedRoad: q.road.id, width: q.road.width, roadPriority: q.road.priority ?? 0, roadControl: q.road.control ?? 'none', junctionMode: q.road.junctionMode ?? 'priority', roadSpeed:q.road.speedLimit??0,roadNoPassing:!!q.road.noPassing,roadBanTrucks:!!q.road.bannedKinds?.includes('truck'),roadTurns:q.road.allowedTurns?.length===1?q.road.allowedTurns[0]:'all' });
        scene.preview(q.road.points, q.road.oneWay ? q.road.width / 2 : q.road.width);
        toast(`Đã chọn đường ${q.road.oneWay ? 'một chiều' : 'hai chiều'} · ${q.road.width} m mỗi chiều`);
      }
      return;
    }
    if (['road', 'curve', 'bridge'].includes(tool)) {
      const snap = tool === 'curve' && anchors.length === 2 ? p : world.snap(p);
      if (!anchors.length) { anchors.push(snap); updateBanner(); return; }
      if (tool === 'curve' && anchors.length === 1) { if (dist(snap, anchors[0]) < 8) { toast('Đường cần dài ít nhất 8 m.'); return; } anchors.push(snap); updateBanner(); return; }
      const path = getPath(snap); if (dist(path[0], path.at(-1)!) < 8) { toast('Đường cần dài ít nhất 8 m.'); return; }
      if (tool === 'bridge' && dist(path[0], path.at(-1)!) < bridgeHeight * 5) { toast(`Cầu cao ${bridgeHeight} m cần dài ít nhất ${bridgeHeight * 5} m để có dốc thoải.`); return; }
      if (sampled(path).some(point => world.houses.some(h => Math.hypot(h.x - point.x, h.z - point.z) < width + 4))) { toast('Đường vướng nhà. Hãy đổi hướng hoặc tháo dỡ nhà trước.'); return; }
      checkpoint(); world.addRoad(path, width); changed('Đã nối thêm một hành trình mới.'); return;
    }
    if (tool === 'house') { checkpoint(); if (world.addHouse(p, world.houses.length % 4)) changed('Nhà mới đã sẵn sàng đón những hành trình.'); else { history.pop(); toast('Chọn chỗ trống cạnh đường, cách mép 4 m và cách nhà khác 9 m.'); } return; }
    if (tool === 'roundabout') { if (world.houses.some(h => Math.abs(Math.hypot(h.x - p.x, h.z - p.z) - roundRadius) < width / 2 + 5)) { toast('Vòng xoay vướng nhà. Chọn vị trí trống hơn.'); return; } checkpoint(); world.roundabout(p, roundRadius, width); changed('Vòng xoay đã kết nối các nhánh đường.'); return; }
    if (tool === 'light') { const q = world.nearest(p); if (!q || q.distance > 12 || q.point.y > 1) { toast('Chọn một giao lộ ở mặt đất.'); return; } const ends = world.roads.flatMap(r => [r.points[0], r.points.at(-1)!]); const node = ends.sort((a, b) => dist(a, p) - dist(b, p))[0]; if (!node || dist(node, p) > 14 || ends.filter(e => dist(e, node) < .3).length < 3) { toast('Đèn tín hiệu cần đặt tại nơi ít nhất ba nhánh đường gặp nhau.'); return; } checkpoint(); const index = world.lights.findIndex(l => Math.hypot(l.x - node.x, l.z - node.z) < 4); if (index >= 0) world.lights.splice(index, 1); else world.lights.push({ x: node.x, z: node.z, offset: 0, phases: signalPlan === 'protected' ? protectedSignalPhases() : undefined }); changed(index >= 0 ? 'Đã gỡ đèn tín hiệu.' : 'Đã lắp đèn · có đèn vàng và khoảng dừng toàn bộ.'); return; }
    if (tool === 'delete') { const h = world.houses.find(h => Math.hypot(h.x - p.x, h.z - p.z) < 5), light = world.lights.find(l => Math.hypot(l.x - p.x, l.z - p.z) < 3), q = world.nearest(p); if (!h && !light && (!q || q.distance > q.road.width + 1)) { toast('Bấm vào công trình cần tháo dỡ.'); return; } checkpoint(); if (h) world.houses = world.houses.filter(v => v !== h); else if (light) world.lights = world.lights.filter(v => v !== light); else if (q) world.roads = world.roads.filter(r => r !== q.road); changed('Đã tháo dỡ. Ctrl+Z để hoàn tác.'); }
  }
  function seek(time: number) {
    timeline.seek(time); runtime.restore();
    patch({ density: sim.target, types: { ...sim.types } });
    scene.update(sim, 1); publish(true);
  }
  function saveObservation() {
    scene.observationGuide.profiles = state().observationProfiles;
    try { localStorage.setItem(observationStorageKey, JSON.stringify(state().observationProfiles)); } catch { /* Keep settings for this session. */ }
  }
  function send(action: GameAction) {
    if (disposed) return;
    const current = state();
    switch (action.type) {
      case 'help': patch({ helpOpen: action.value }); break;
      case 'tab': patch({ tab: action.value }); if (action.value === 'traffic') setTool('select'); break;
      case 'tool': setTool(action.value); break;
      case 'width': case 'bridgeHeight': case 'roundRadius':
        patch({ [action.type]: action.value }); if (hover && current.tool !== 'select') preview(hover); break;
      case 'roadPriority': case 'roadControl': case 'junctionMode': case 'roadSpeed': case 'roadNoPassing': case 'roadBanTrucks': case 'roadTurns': patch({ [action.type]: action.value }); break;
      case 'applyRoad': {
        const road = world.roads.find(r => r.id === current.selectedRoad);
        if (!road) break;
        checkpoint(); Object.assign(road, { width: current.width, priority: current.roadPriority, control: current.roadControl, junctionMode: current.junctionMode, speedLimit:current.roadSpeed>0?current.roadSpeed:undefined, noPassing:current.roadNoPassing, bannedKinds:current.roadBanTrucks?['truck']:[], allowedTurns:current.roadTurns==='all'?undefined:[current.roadTurns] });
        changed('Đã cập nhật bề rộng và quyền ưu tiên của đường.'); patch({ selectedRoad: null }); break;
      }
      case 'undo': undo(); break;
      case 'cancel': setTool('select'); break;
      case 'clearVehicle': clearVehicle(); break;
      case 'drivingSide':
        if (action.value !== world.drivingSide) { checkpoint(); world.setDrivingSide(action.value); changed(`Đã chuyển sang đi bên ${action.value === 'right' ? 'phải' : 'trái'}.`); } break;
      case 'signalPlan':
        checkpoint(); for (const light of world.lights) light.phases = action.value === 'protected' ? protectedSignalPhases() : undefined;
        changed('Đã cập nhật pha đèn giao lộ.'); break;
      case 'density': sim.target = action.value; patch({ density: action.value }); break;
      case 'vehicleKind': sim.types[action.kind] = action.value; patch({ types: { ...sim.types } }); break;
      case 'debug': scene.debug = action.value; patch({ debug: action.value }); break;
      case 'showObservation': scene.observationGuide.enabled = action.value; patch({ showObservation: action.value }); break;
      case 'observationKind': patch({ observationKind: action.value }); break;
      case 'observation': {
        const kind = current.observationKind;
        patch({ observationProfiles: { ...current.observationProfiles, [kind]: { ...current.observationProfiles[kind], [action.side]: { ...current.observationProfiles[kind][action.side], [action.field]: action.value } } } });
        saveObservation(); break;
      }
      case 'resetObservation':
        patch({ observationProfiles: { ...current.observationProfiles, [current.observationKind]: defaultObservationProfiles()[current.observationKind] } }); saveObservation(); break;
      case 'pause': sim.paused = !sim.paused; publish(); break;
      case 'speed': patch({ speed: action.value }); break;
      case 'timeline': seek(action.value); break;
      case 'rewind': seek(sim.time - 5); break;
      case 'latest': seek(timeline.end); break;
      case 'exportDiagnostics': {
        const diagnosis=scene.trajectoryGuide.diagnostics;
        if(!diagnosis||diagnosis.vehicleId!==scene.selectedVehicleId)break;
        const url=URL.createObjectURL(new Blob([JSON.stringify(diagnosis,null,2)],{type:'application/json'}));
        const link=document.createElement('a');link.href=url;link.download=`vehicle-${diagnosis.vehicleId}-diagnostics.json`;link.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);break;
      }
      case 'camera':
        switch (action.value) {
          case 'rotate': patch({ rotateCamera: !current.rotateCamera }); setTool('select'); toast(!current.rotateCamera ? 'Kéo chuột hoặc một ngón tay để xoay và đổi góc cao thấp. Giữ Shift khi kéo để di chuyển.' : 'Kéo để di chuyển bản đồ. Chuột phải để xoay.'); break;
          case 'left': scene.orbit(-Math.PI / 4); break;
          case 'right': scene.orbit(Math.PI / 4); break;
          case 'up': scene.orbit(0, -Math.PI / 12); break;
          case 'down': scene.orbit(0, Math.PI / 12); break;
          case 'home': scene.home(); break;
          case 'region': scene.region(); break;
          case 'top': scene.top(); break;
          case 'in': scene.zoom(1.2); break;
          case 'out': scene.zoom(1 / 1.2); break;
        } break;
      case 'night': scene.setNight(!scene.night); patch({ night: scene.night }); break;
      case 'save':
        try { localStorage.setItem(cityStorageKey, world.serialize()); dirty = false; patch({ saveStatus: 'Đã lưu trên trình duyệt này' }); toast('Đã lưu thành phố trên thiết bị của bạn.'); }
        catch { toast('Không lưu được: bộ nhớ trình duyệt không khả dụng.'); } break;
      case 'load':
        try {
          const saved = localStorage.getItem(cityStorageKey);
          if (!saved) { toast('Chưa có bản lưu. Hãy lưu thành phố trước.'); break; }
          checkpoint(); world.restore(saved); changed('Đã mở bản lưu thành phố.'); dirty = false; patch({ saveStatus: 'Đã tải bản lưu' });
        } catch { toast('Không thể đọc bản lưu trong trình duyệt.'); } break;
      case 'pointerDown': down = { x: action.x, y: action.y }; dragged = false; break;
      case 'pointerMove':
        if (action.buttons && Math.hypot(action.x - down.x, action.y - down.y) > 5) dragged = true;
        hover = scene.pick(action.x, action.y); if (hover && current.tool !== 'select') preview(hover); break;
      case 'pointerUp': {
        if (action.button !== 0 || dragged || Math.hypot(action.x - down.x, action.y - down.y) > 5) break;
        if (current.tool === 'select') {
          const id = scene.pickVehicle(action.x, action.y, action.pointerType === 'touch' ? 14 : 8);
          if (id !== null) { selectVehicle(id); break; }
          clearVehicle();
        }
        const point = scene.pick(action.x, action.y); if (point) clickMap(point); break;
      }
    }
  }
  function onKeyDown(event: KeyboardEvent) {
    if ((event.target instanceof HTMLElement && event.target.matches('input,textarea,select')) || state().helpOpen) return;
    if (event.key === 'Escape') send({ type: 'cancel' });
    if (event.code === 'Space') { event.preventDefault(); send({ type: 'pause' }); }
    if ((event.ctrlKey || event.metaKey) && event.key === 'z') { event.preventDefault(); undo(); }
    const tool = tools.find(tool => tool.key === event.key);
    if (tool) setTool(tool.id);
  }
  function onBeforeUnload(event: BeforeUnloadEvent) { if (dirty) { event.preventDefault(); event.returnValue = ''; } }
  function frame(now: number) {
    if (disposed) return;
    if (document.hidden) {
      fpsStartedAt = null; fpsFrames = 0;
    } else if (fpsStartedAt === null) {
      fpsStartedAt = now; fpsFrames = 0;
    } else {
      fpsFrames++;
      const duration = now - fpsStartedAt;
      if (duration >= 1000) {
        patch({ fps: Math.round(fpsFrames * 1000 / duration) });
        fpsStartedAt = now; fpsFrames = 0;
      }
    }
    const elapsed = Math.min((now - last) / 1000, .1); last = now;
    runtime.advance(elapsed*state().speed);
    scene.update(sim, sim.paused?1:1-Math.exp(-elapsed*30));
    uiClock += elapsed; statsClock += elapsed;
    if (uiClock >= .1) { publish(statsClock >= .5); uiClock = 0; if (statsClock >= .5) statsClock = 0; }
    animationFrame = requestAnimationFrame(frame);
  }
  const debug = {
    diagnostics: () => scene.trajectoryGuide.diagnostics,
    trajectory: () => ({visible:scene.trajectoryGuide.group.visible,updates:scene.trajectoryGuide.updates}),
    snapshot: () => ({ vehicles: sim.vehicles.length, roads: world.roads.length, houses: world.houses.length, completed: sim.completed, time: sim.time, paused: sim.paused, drivingSide: world.drivingSide, selectedVehicleId: scene.selectedVehicleId, observationVisible: scene.observationGuide.group.visible, observedVehicleId: scene.observedVehicleId, observations: scene.observations, observationLinkIds: scene.observationLinks.ids }),
    project: (x: number, z: number, y = 0) => scene.project({ x, y, z }),
    get world() { return world; }, get simulation() { return sim; },
    sync: () => runtime.restore(),
    loadTrafficBenchmark: async (count=10000, mode:'roads'|'junctions'='roads') => {
      const {createTrafficLoad,createJunctionLoad}=await import('../traffic-load');const load=mode==='junctions'?createJunctionLoad(count):createTrafficLoad(Math.min(10000,count));
      sim.world=load.world;sim.engine=load.engine;sim.vehicles=load.vehicles;sim.time=0;sim.target=0;sim.paused=false;
      timeline.reset();runtime.restore();
      const cx=mode==='junctions'?1320:750,cz=mode==='junctions'?1045:750,span=mode==='junctions'?1500:900;
      scene.controls.target.set(cx,0,cz);scene.camera.position.set(cx,span*2.5,cz+.1);scene.camera.far=8000;
      scene.camera.left=-span*1.5;scene.camera.right=span*1.5;scene.camera.top=span;scene.camera.bottom=-span;scene.camera.zoom=1;scene.camera.updateProjectionMatrix();scene.controls.update();
    },
    performance: () => ({...sim.engine.metrics, runtime: runtime.status, drawCalls: scene.renderer.info.render.calls, triangles: scene.renderer.info.render.triangles,adoptionMs:runtime.adoptionMs}),
  };
  const debugWindow = window as unknown as { __PHO_FLOW__?: typeof debug; };
  function dispose() {
    disposed = true;
    cancelAnimationFrame(animationFrame); window.clearTimeout(toastTimer);
    if (debugWindow.__PHO_FLOW__ === debug) delete debugWindow.__PHO_FLOW__;
    runtime.dispose();scene.dispose();
  }
  try {
    scene.rebuild(world); scene.setCameraInteraction(state().rotateCamera, state().tool === 'select');
    let profiles;
    try { profiles = readObservationProfiles(JSON.parse(localStorage.getItem(observationStorageKey) ?? 'null')); } catch { profiles = defaultObservationProfiles(); }
    patch({ observationProfiles: profiles, ready: true, error: null });
    scene.observationGuide.profiles = profiles;
    debugWindow.__PHO_FLOW__ = debug;
    publish(true); animationFrame = requestAnimationFrame(frame);
  } catch (error) { dispose(); throw error; }
  return { send, onKeyDown, onBeforeUnload, dispose };
}
export type GameController = ReturnType<typeof createGameController>;
