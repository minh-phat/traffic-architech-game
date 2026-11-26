import type { GameProps } from '../../game/game-state';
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
      <small>Đường nối xanh lam: xe liên quan phía trước hoặc giao cắt · hồng: phía sau. Chỉnh vùng ở tab Giao thông.<br />Vùng xanh: phạm vi đánh lái khi tiến · vùng cam: khi lùi.<br />Đường trắng: cung theo góc lái hiện tại (tiến và lùi).<br />Vùng đánh lái tính theo tâm xe, chưa xét vật cản hoặc bề rộng thân xe.<br />Vùng màu: không gian thân xe quét qua.<br />Khung xe: kích thước và góc xoay trong 30 m tới.<br />Dự báo có thể đổi khi xe tránh nhau.<br />Bấm xe khác để đổi · Bấm chỗ trống hoặc Esc để bỏ chọn.</small>
    </section>
  );
}
