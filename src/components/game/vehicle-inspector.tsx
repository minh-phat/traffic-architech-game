import { vehicleNames, type GameProps } from '../../game/game-state';
import { Icon } from './icon';
import { MOTION_LABELS } from '../../vehicle-motion';

export function VehicleInspector({ state, send }: GameProps) {
  return (
    <section id="vehicle-inspector" className="vehicle-inspector" aria-label="Phương tiện đang chọn" hidden={!state.inspector}>
      <div className="inspector-heading">
        <span>
          <Icon name="navigation-2" /> ĐANG XEM RIÊNG</span>
        <button id="clear-vehicle" aria-label="Bỏ chọn phương tiện" title="Bỏ chọn (Esc)" onClick={() => send({ type: 'clearVehicle' })}>
          <Icon name="x" />
        </button>
      </div>
      <strong id="vehicle-name">{state.inspector?.name}</strong>
      <p id="vehicle-motion" aria-live="polite" data-state={state.inspector?.motion}>{state.inspector ? `Trạng thái xe: ${MOTION_LABELS[state.inspector.motion]}` : ''}</p>
      <p id="vehicle-acceleration" title="Giá trị dương: tăng tốc; âm: giảm tốc; gần 0: giữ tốc độ. Khi lùi, gia tốc tính theo độ lớn tốc độ.">{state.inspector?.acceleration}</p>
      <p id="vehicle-details">{state.inspector?.details}</p>
      <p id="vehicle-blockage" hidden={!state.inspector?.blockage}>{state.inspector?.blockage}</p>
      <div id="vehicle-ai-awareness" className="vehicle-ai-awareness">
        <strong>Phương tiện AI đang xét ({state.inspector?.awareness.length ?? 0})</strong>
        <p>Các xe được AI xét khi tính tốc độ, đánh lái và quyền đi qua giao lộ ở bước mô phỏng gần nhất.</p>
        {state.inspector?.awareness.length ? <ul>
          {state.inspector.awareness.map(target => <li key={target.id} data-vehicle-id={target.id}>
            <strong>{vehicleNames[target.kind]} #{target.id}</strong>
            <span>{target.distance.toFixed(1)} m · {target.rear ? 'Phía sau' : 'Phía trước / bên cạnh'}</span>
            <span>{target.reasons.join(' · ')}</span>
          </li>)}
        </ul> : <p>{state.inspector?.awarenessReady
          ? 'AI chưa có xe liên quan cần xét trong bước này.'
          : 'Chưa có dữ liệu quyết định AI. Cho mô phỏng chạy để cập nhật.'}</p>}
      </div>
      <small>Đường nối xanh lam: xe AI xét phía trước / bên cạnh · hồng: phía sau.<br />Danh sách phản ánh logic điều khiển AI, không phụ thuộc vùng nhìn hình học.<br />Bấm xe khác để đổi · Bấm chỗ trống hoặc Esc để bỏ chọn.</small>
    </section>
  );
}
