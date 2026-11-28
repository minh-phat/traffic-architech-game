import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';
import type { RefObject, PointerEvent } from 'react';
import { VehicleInspector } from './vehicle-inspector';
import { CameraControls } from './camera-controls';
import { PlaybackControls } from './playback-controls';

export function GameViewport({ state, send, canvasRef, viewportRef }: GameProps & { canvasRef: RefObject<HTMLCanvasElement | null>; viewportRef: RefObject<HTMLElement | null>; }) {
  const pointer = (type: 'pointerDown' | 'pointerUp' | 'pointerMove') => (event: PointerEvent<HTMLCanvasElement>) => send({ type, x: event.clientX, y: event.clientY, button: event.button, buttons: event.buttons, pointerType: event.pointerType });
  return (
    <section ref={viewportRef} className="viewport" aria-label="Bản đồ thành phố 3D">
      <canvas id="city-canvas" aria-label="Bản đồ xây dựng tương tác" ref={canvasRef} style={{ cursor: state.tool === 'select' ? 'grab' : state.tool === 'delete' ? 'not-allowed' : 'crosshair' }} onPointerDown={pointer('pointerDown')} onPointerUp={pointer('pointerUp')} onPointerMove={pointer('pointerMove')} onContextMenu={event => event.preventDefault()}>
      </canvas>
      <div className="map-top">
        <div className="city-chip">
          <span className={`live-dot ${state.paused ? 'paused' : ''}`}>
          </span>
          <div>
            <strong>{state.paused ? 'Thành phố đang tạm dừng' : 'Thành phố đang chuyển động'}</strong>
            <small id="city-subtitle">Nhiều khu phố, những hành trình mới.</small>
          </div>
        </div>
        <button id="day-night" className="floating-button" title="Đổi ngày / đêm" onClick={() => send({ type: 'night' })}>
          <Icon name={state.night ? 'moon' : 'sun'} />
        </button>
      </div>
      <VehicleInspector state={state} send={send} />
      <div className="map-title">
        <span>THẾ GIỚI CỦA BẠN</span>
        <h2>Một nhịp sống mới.</h2>
        <p>Xây những con đường. Mở những khả năng.</p>
      </div>
      <CameraControls state={state} send={send} />
      <div className="compass">
        <span>N</span>
        <Icon name="navigation-2" />
        <small>100 m</small>
        <div>
        </div>
      </div>
      <div id="drawing-banner" className="drawing-banner" hidden={!state.banner}>
        <span id="drawing-text">{state.banner}</span>
        <button id="cancel-draw" onClick={() => send({ type: 'cancel' })}>Hủy <kbd>Esc</kbd>
        </button>
      </div>
      <PlaybackControls state={state} send={send} />
      <div id="toast" role="status" className={`toast ${state.toast ? 'show' : ''}`}>{state.toast}</div>
      <div className="loading" id="loading" hidden={state.ready}>{state.error ? <div role="alert">
        <strong>{state.error}</strong>
        <p>Hãy bật tăng tốc phần cứng hoặc mở bằng Chrome / Edge mới.</p>
      </div> : <>
        <div className="loading-mark">
          <Icon name="route" />
        </div>
        <strong>Đang đánh thức thành phố…</strong>
      </>}</div>
    </section>
  );
}
