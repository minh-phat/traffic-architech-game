import type { GameProps, GameState } from '../../game/game-state';
import { Icon } from './icon';
import { vehicleNames } from '../../game/game-state';
import { SPECS } from '../../simulation';

export function TrafficPanel({ state, send }: GameProps) {
  return (
    <div id="traffic-panel" hidden={state.tab !== 'traffic'}>
      <div className="label-row">
        <h2>Nhịp sống thành phố</h2>
        <span>LIVE</span>
      </div>
      <section className="settings-card driving-side-card">
        <label htmlFor="driving-side">Phía lưu thông</label>
        <select id="driving-side" aria-describedby="driving-side-note" value={state.drivingSide} onChange={event => send({ type: 'drivingSide', value: event.currentTarget.value as GameState['drivingSide'] })}>
          <option value="right">Đi bên phải</option>
          <option value="left">Đi bên trái</option>
        </select>
        <p id="driving-side-note">Áp dụng cho toàn thành phố và chiều vòng xoay. </p>
      </section>
      <section className="settings-card driving-side-card">
        <label htmlFor="signal-plan">Pha đèn giao lộ</label>
        <select id="signal-plan" value={state.signalPlan} onChange={event => send({ type: 'signalPlan', value: event.currentTarget.value as GameState['signalPlan'] })}>
          <option value="shared">Hai hướng, có đèn vàng</option>
          <option value="protected">Các pha đi thẳng và rẽ riêng</option>
        </select>
        <p>Áp dụng cho các đèn hiện có.</p>
      </section>
      <p className="panel-copy">Xe xuất phát từ nhà và đi đến nhà khác. Xe có thể chạy song song trong cùng phần đường khi đủ khoảng trống.</p>
      <p id="traffic-load" className="panel-copy">Trên bản đồ: {state.stats.vehicles.toLocaleString('vi-VN')} / mục tiêu {state.density.toLocaleString('vi-VN')} xe.</p>
      <div className="vehicle-list">{(['bike', 'car', 'truck'] as const).map((kind, i) => <label key={kind} className="vehicle-row">
        <span className={`vehicle-symbol ${kind}`}>
          <Icon name={['bike', 'car-front', 'truck'][i]} />
        </span>
        <span>
          <strong>{vehicleNames[kind]}</strong>
          <small>{SPECS[kind].width} × {SPECS[kind].length} m</small>
        </span>
        <input type="checkbox" data-kind={kind} checked={state.types[kind]} onChange={event => send({ type: 'vehicleKind', kind, value: event.currentTarget.checked })} />
      </label>)}</div>
      <section className="settings-card observation-card">
        <div className="label-row">
          <h2>Vùng quan sát</h2>
          <span className="mini-tag">XE ĐANG CHỌN</span>
        </div>
        <label className="observation-toggle">
          <input type="checkbox" id="show-observation" checked={state.showObservation} onChange={event => send({ type: 'showObservation', value: event.currentTarget.checked })} /> Hiện vùng quan sát</label>
        <label htmlFor="observation-kind">Loại phương tiện</label>
        <select id="observation-kind" value={state.observationKind} onChange={event => send({ type: 'observationKind', value: event.currentTarget.value as GameState['observationKind'] })}>
          <option value="bike">Xe máy</option>
          <option value="car">Xe con</option>
          <option value="truck">Xe tải</option>
        </select>
        <p>Chọn một xe trên bản đồ để xem vùng của xe đó. Cài đặt áp dụng cho mọi xe cùng loại.</p>
        <div className="observation-side front">
          <strong>Phía trước</strong>
          <label htmlFor="observation-front-range">Tầm nhìn <output id="observation-front-range-value">{state.observationProfiles[state.observationKind].front.range + ' m'}</output>
          </label>
          <input type="range" id="observation-front-range" min="0" max="50" step="1" value={state.observationProfiles[state.observationKind].front.range} onChange={event => send({ type: 'observation', side: 'front', field: 'range', value: Number(event.currentTarget.value) })} />
          <label htmlFor="observation-front-angle">Góc quan sát <output id="observation-front-angle-value">{state.observationProfiles[state.observationKind].front.angle + ' °'}</output>
          </label>
          <input type="range" id="observation-front-angle" min="0" max="360" step="5" value={state.observationProfiles[state.observationKind].front.angle} onChange={event => send({ type: 'observation', side: 'front', field: 'angle', value: Number(event.currentTarget.value) })} />
          <label htmlFor="observation-front-verticalAngle">Góc lên / xuống <output id="observation-front-verticalAngle-value">{state.observationProfiles[state.observationKind].front.verticalAngle + ' °'}</output>
          </label>
          <input type="range" id="observation-front-verticalAngle" min="0" max="180" step="5" value={state.observationProfiles[state.observationKind].front.verticalAngle} onChange={event => send({ type: 'observation', side: 'front', field: 'verticalAngle', value: Number(event.currentTarget.value) })} />
        </div>
        <div className="observation-side rear">
          <strong>Phía sau</strong>
          <label htmlFor="observation-rear-range">Tầm nhìn <output id="observation-rear-range-value">{state.observationProfiles[state.observationKind].rear.range + ' m'}</output>
          </label>
          <input type="range" id="observation-rear-range" min="0" max="50" step="1" value={state.observationProfiles[state.observationKind].rear.range} onChange={event => send({ type: 'observation', side: 'rear', field: 'range', value: Number(event.currentTarget.value) })} />
          <label htmlFor="observation-rear-angle">Góc quan sát <output id="observation-rear-angle-value">{state.observationProfiles[state.observationKind].rear.angle + ' °'}</output>
          </label>
          <input type="range" id="observation-rear-angle" min="0" max="360" step="5" value={state.observationProfiles[state.observationKind].rear.angle} onChange={event => send({ type: 'observation', side: 'rear', field: 'angle', value: Number(event.currentTarget.value) })} />
          <label htmlFor="observation-rear-verticalAngle">Góc lên / xuống <output id="observation-rear-verticalAngle-value">{state.observationProfiles[state.observationKind].rear.verticalAngle + ' °'}</output>
          </label>
          <input type="range" id="observation-rear-verticalAngle" min="0" max="180" step="5" value={state.observationProfiles[state.observationKind].rear.verticalAngle} onChange={event => send({ type: 'observation', side: 'rear', field: 'verticalAngle', value: Number(event.currentTarget.value) })} />
        </div>
        <button type="button" id="observation-reset" onClick={() => send({ type: 'resetObservation' })}>Khôi phục loại xe này</button>
        <p>Góc là tổng độ mở ngang và lên/xuống. Vùng xanh lam/hồng minh họa tầm quan sát 3D.</p>
      </section>
      <section className="settings-card">
        <label className="range-label" htmlFor="density">Số xe mục tiêu <strong id="density-value">{state.density}</strong>
        </label>
        <input id="density" type="range" min="0" max="10000" step="5" value={state.density} onChange={event => send({ type: 'density', value: Number(event.currentTarget.value) })} />
        <div className="range-ticks">
          <span>Thư thả</span>
          <span>Giờ cao điểm</span>
        </div>
      </section>
      <label className="toggle-row">
        <span>
          <Icon name="scan" /> Khung kích thước xe đang chọn</span>
        <input type="checkbox" id="debug" checked={state.debug} onChange={event => send({ type: 'debug', value: event.currentTarget.checked })} />
      </label>
      <div className="tip-card">
        <Icon name="shield-check" />
        <div>
          <strong>Khoảng trống quyết định dòng xe</strong>
          <p>Xe giảm tốc, nhường đường và chọn khoảng trống trong phần đường cùng chiều. Số xe thực tế phụ thuộc chỗ trống trên bản đồ.</p>
        </div>
      </div>
    </div>
  );
}
