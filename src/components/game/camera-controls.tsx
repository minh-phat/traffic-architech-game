import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';

export function CameraControls({ state, send }: GameProps) {
  return (
    <div className="map-controls" role="group" aria-label="Điều khiển camera">
      <button id="camera-rotate" aria-label="Kéo để xoay camera" aria-pressed={state.rotateCamera} title={state.rotateCamera ? 'Tắt kéo để xoay camera' : 'Bật kéo để xoay camera'} onClick={() => send({ type: 'camera', value: 'rotate' })}>
        <Icon name="rotate-cw" />
      </button>
      <div className="camera-orbit">
        <button id="camera-up" title="Nhìn từ cao hơn · 15°" aria-label="Nâng góc nhìn 15 độ" onClick={() => send({ type: 'camera', value: 'up' })}>↑</button>
        <button id="camera-left" title="Xoay trái 45°" aria-label="Xoay trái 45 độ" onClick={() => send({ type: 'camera', value: 'left' })}>↶</button>
        <button id="camera-right" title="Xoay phải 45°" aria-label="Xoay phải 45 độ" onClick={() => send({ type: 'camera', value: 'right' })}>↷</button>
        <button id="camera-down" title="Nhìn từ thấp hơn · 15°" aria-label="Hạ góc nhìn 15 độ" onClick={() => send({ type: 'camera', value: 'down' })}>↓</button>
      </div>
      <span>
      </span>
      <button id="camera-home" title="Đặt lại góc nhìn" onClick={() => send({ type: 'camera', value: 'home' })}>
        <Icon name="focus" />
      </button>
      <button id="camera-top" title="Góc nhìn từ trên xuống" onClick={() => send({ type: 'camera', value: 'top' })}>
        <Icon name="layers-2" />
      </button>
      <button id="camera-region" title="Xem toàn bản đồ · 12 km²" aria-label="Xem toàn bản đồ" onClick={() => send({ type: 'camera', value: 'region' })}>
        <Icon name="scan" />
      </button>
      <span>
      </span>
      <button id="zoom-in" title="Phóng to" onClick={() => send({ type: 'camera', value: 'in' })}>
        <Icon name="plus" />
      </button>
      <button id="zoom-out" title="Thu nhỏ" onClick={() => send({ type: 'camera', value: 'out' })}>
        <Icon name="minus" />
      </button>
    </div>
  );
}
