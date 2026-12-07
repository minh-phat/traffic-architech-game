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
        <h2>Nhận biết của AI</h2>
        <p>Bấm vào một xe trên bản đồ để xem các phương tiện AI xét khi giữ khoảng cách, đánh lái, vượt hoặc nhường ở giao lộ.</p>
        <p>Đường nối xanh lam chỉ các xe phía trước / bên cạnh; màu hồng chỉ các xe phía sau. Bảng thông tin ghi lý do AI xét từng xe.</p>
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
