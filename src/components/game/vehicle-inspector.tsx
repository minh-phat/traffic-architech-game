import { vehicleNames, type GameProps } from '../../game/game-state';
import { Icon } from './icon';
import { MOTION_LABELS } from '../../vehicle-motion';

export function VehicleInspector({ state, send }: GameProps) {
  const diagnosis=state.inspector?.diagnostics;
  const laneNames:Record<string,string>={road:'Đường thường',junction:'Đoạn nối giao lộ',departure:'Lối ra khỏi nhà',arrival:'Lối vào nhà'};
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
      <div id="vehicle-trajectory-info" className="vehicle-ai-awareness">
        <strong>Quỹ đạo &amp; nguyên nhân dừng</strong>
        <p>Xanh lam: đường dự kiến trong 60 m tới · cam: đoạn giao lộ đã giữ chỗ · khung: kích thước thân xe · vòng đỏ: xe đang cản.</p>
        <p>Đây là hình học lộ trình, không phải cam kết xe sẽ đi được qua vật cản.</p>
        {diagnosis ? <>
          <p id="vehicle-stop-reason"><b>{diagnosis.stop.label}</b></p>
          <dl className="vehicle-diagnostic-facts">
            <dt>Đoạn đang đi</dt><dd>{diagnosis.lane ? `${laneNames[diagnosis.lane.type]??diagnosis.lane.type} #${diagnosis.lane.id}` : 'Chưa có hành trình'}</dd>
            <dt>Còn trên đoạn</dt><dd>{diagnosis.lane?.remainingM?.toFixed(1)??'—'} m</dd>
            <dt>Tốc độ mục tiêu</dt><dd>{diagnosis.targetSpeedMps===null?'—':(diagnosis.targetSpeedMps*3.6).toFixed(1)} km/h</dd>
            <dt>Sau giới hạn AI</dt><dd>{diagnosis.commandedSpeedMps===null?'—':(diagnosis.commandedSpeedMps*3.6).toFixed(1)} km/h</dd>
            <dt>Hành lang giao lộ</dt><dd>{diagnosis.reservation.locked?`Đã khóa ngang · đoạn #${diagnosis.reservation.laneId} · lệch ${diagnosis.reservation.offsetM?.toFixed(2)??'—'} m`:'Chưa giữ chỗ'}</dd>
          </dl>
          <p id="vehicle-avoidance">{diagnosis.avoidance.eligible?'Được phép thử hướng tránh trong làn.':'Không được bắt đầu tìm hướng tránh:'}</p>
          {!diagnosis.avoidance.eligible&&<ul>{diagnosis.avoidance.restrictions.map(reason=><li key={reason}>{reason}</li>)}</ul>}
          {diagnosis.reservation.locked&&<p>AI giữ vị trí ngang đã đăng ký khi đi qua giao lộ.</p>}
          {diagnosis.blocker&&<p>Xe cản #{diagnosis.blocker.id}: {(diagnosis.blocker.speedMps*3.6).toFixed(1)} km/h · khoảng hở an toàn theo trục xe: {diagnosis.blocker.safetyGapM.toFixed(2)} m.{diagnosis.blocker.treatedAsStationary?' AI coi xe này như vật cản đứng yên do lệch hướng.':''}</p>}
          <p>Khi không tiến được, xe cũng không dịch ngang tại chỗ.</p>
          {!diagnosis.trajectory.points.length&&<p>Chưa có hành trình để vẽ quỹ đạo.</p>}
          <button id="export-vehicle-diagnostics" onClick={()=>send({type:'exportDiagnostics'})}>Tải chẩn đoán JSON</button>
          <small>Bước mô phỏng {diagnosis.simulationTime.toFixed(2)} s · dữ liệu gồm mã nguyên nhân, xe cản, điều kiện tránh và tọa độ quỹ đạo.</small>
        </> : <p>Đang cập nhật dữ liệu xe đang chọn…</p>}
      </div>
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
