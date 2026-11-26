import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';
import { formatTime } from '../../game/game-state';

export function PlaybackControls({ state, send }: GameProps) {
  return (
    <>
      <div className="time-travel">
        <button id="rewind-time" title="Lùi 5 giây" disabled={state.timeline.time <= state.timeline.start} onClick={() => send({ type: 'rewind' })}>↶ 5s</button>
        <label htmlFor="timeline">Tua thời gian <output id="timeline-time">{`${formatTime(state.timeline.time)} / ${formatTime(state.timeline.end)}`}</output>
        </label>
        <input id="timeline" type="range" step="0.5" aria-label="Tua thời gian mô phỏng" value={state.timeline.time} onChange={event => send({ type: 'timeline', value: Number(event.currentTarget.value) })} min={state.timeline.start} max={state.timeline.end} disabled={state.timeline.start === state.timeline.end} />
        <button id="latest-time" title="Về mốc mới nhất đã lưu" disabled={state.timeline.time >= state.timeline.end} onClick={() => send({ type: 'latest' })}>Mới nhất</button>
        <small>Kéo để xem · Bấm ▶ để chạy tiếp từ mốc đã chọn</small>
      </div>
      <div className="bottom-hud">
        <div className="playback">
          <button id="play-pause" className="play-pause" title="Tạm dừng (Space)" aria-label={state.paused ? 'Tiếp tục' : 'Tạm dừng'} onClick={() => send({ type: 'pause' })}>
            <Icon name={state.paused ? 'play' : 'pause'} />
          </button>
          <div className="speed-group">
            <button data-speed={1} className={state.speed === 1 ? 'active' : ''} onClick={() => send({ type: 'speed', value: 1 })}>1×</button>
            <button data-speed={2} className={state.speed === 2 ? 'active' : ''} onClick={() => send({ type: 'speed', value: 2 })}>2×</button>
            <button data-speed={4} className={state.speed === 4 ? 'active' : ''} onClick={() => send({ type: 'speed', value: 4 })}>4×</button>
          </div>
          <span className="hud-divider">
          </span>
          <div className="simulation-time">
            <Icon name="clock-3" />
            <span id="sim-time">{state.stats.clock}</span>
          </div>
        </div>
        <div className="map-shortcuts">
          <span>
            <Icon name="mouse" /> <span id="camera-gesture">{state.rotateCamera ? 'Kéo chuột trái để xoay' : 'Kéo để di chuyển'}</span>
          </span>
          <span>Cuộn để thu phóng</span>
          <span>Shift + kéo để di chuyển</span>
        </div>
      </div>
    </>
  );
}
