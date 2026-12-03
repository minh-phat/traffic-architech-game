import type { GameProps, GameState } from '../../game/game-state';
import { Icon } from './icon';
import { hints, tools } from '../../game/game-state';

export function BuildPanel({ state, send }: GameProps) {
  return (
    <div id="build-panel" hidden={state.tab !== 'build'}>
      <div className="label-row">
        <h2>Công cụ xây dựng</h2>
        <span>01 — 08</span>
      </div>
      <div className="tool-grid">{tools.map(tool => <button key={tool.id} className={`tool ${state.tool === tool.id ? 'active' : ''}`} data-tool={tool.id} title={`${tool.name} (${tool.key})`} onClick={() => send({ type: 'tool', value: tool.id })}>
        <span className="tool-key">{tool.key}</span>
        <Icon name={tool.icon} />
        <span>{tool.name}</span>
      </button>)}</div>
      <section className="settings-card">
        <div className="label-row">
          <h2 id="settings-title">Thiết lập đường</h2>
          <span className="mini-tag">HAI CHIỀU</span>
        </div>
        <label className="range-label" htmlFor="road-width">Bề rộng mỗi chiều <strong>
          <span id="width-value">{state.width}</span>
          <small> m</small>
        </strong>
        </label>
        <input id="road-width" type="range" min="3" max="10" step=".5" value={state.width} onChange={event => send({ type: 'width', value: Number(event.currentTarget.value) })} />
        <div className="range-ticks">
          <span>3 m</span>
          <span>10 m</span>
        </div>
        <div className="road-diagram">
          <span className="diagram-car">
          </span>
          <span className="diagram-bike">
          </span>
          <span className="diagram-truck">
          </span>
          <div className="diagram-line">
          </div>
          <span className="diagram-arrow">{state.drivingSide === 'right' ? '←' : '→'}</span>
          <span className="diagram-arrow right">{state.drivingSide === 'right' ? '→' : '←'}</span>
        </div>
        <div className="settings-note">
          <Icon name="move-horizontal" />
          <span>Nhiều xe có thể chạy song song khi đường đủ rộng.</span>
        </div>
        <div id="bridge-setting" hidden={state.tool !== 'bridge'}>
          <label className="range-label" htmlFor="bridge-height">Độ cao cầu <strong>
            <span id="height-value">{state.bridgeHeight}</span> m</strong>
          </label>
          <input id="bridge-height" type="range" min="4" max="12" value={state.bridgeHeight} onChange={event => send({ type: 'bridgeHeight', value: Number(event.currentTarget.value) })} />
        </div>
        <div id="round-setting" hidden={state.tool !== 'roundabout'}>
          <label className="range-label" htmlFor="round-radius">Bán kính vòng xoay <strong>
            <span id="radius-value">{state.roundRadius}</span> m</strong>
          </label>
          <input id="round-radius" type="range" min="8" max="22" value={state.roundRadius} onChange={event => send({ type: 'roundRadius', value: Number(event.currentTarget.value) })} />
        </div>
        <div id="selected-road" hidden={state.selectedRoad === null}>
          <label htmlFor="road-priority">Mức ưu tiên</label>
          <select id="road-priority" value={state.roadPriority} onChange={event => send({ type: 'roadPriority', value: Number(event.currentTarget.value) })}>
            <option value="0">Đường thường</option>
            <option value="1">Đường chính</option>
          </select>
          <label htmlFor="road-control">Khi tới giao lộ</label>
          <select id="road-control" value={state.roadControl} onChange={event => send({ type: 'roadControl', value: event.currentTarget.value as GameState['roadControl'] })}>
            <option value="none">Theo quyền ưu tiên</option>
            <option value="yield">Nhường đường</option>
            <option value="stop">Dừng bắt buộc</option>
          </select>
          <label htmlFor="junction-mode">Giao lộ ở hai đầu đoạn đường</label>
          <select id="junction-mode" value={state.junctionMode} onChange={event => send({ type: 'junctionMode', value: event.currentTarget.value as GameState['junctionMode'] })}>
            <option value="priority">Theo ưu tiên và thứ tự đến</option>
            <option value="zipper">Nhập dòng luân phiên</option>
            <option value="all-way-stop">Dừng rồi đi theo lượt</option>
          </select>
          <label htmlFor="road-speed">Giới hạn tốc độ</label>
          <select id="road-speed" value={state.roadSpeed} onChange={event=>send({type:'roadSpeed',value:Number(event.currentTarget.value)})}>
            <option value="0">Theo loại xe</option><option value="5.56">20 km/h</option><option value="8.33">30 km/h</option><option value="11.11">40 km/h</option><option value="13.89">50 km/h</option>
          </select>
          <label><input id="road-no-passing" type="checkbox" checked={state.roadNoPassing} onChange={event=>send({type:'roadNoPassing',value:event.currentTarget.checked})}/> Cấm vượt</label>
          <label><input id="road-ban-trucks" type="checkbox" checked={state.roadBanTrucks} onChange={event=>send({type:'roadBanTrucks',value:event.currentTarget.checked})}/> Cấm xe tải</label>
          <label htmlFor="road-turns">Hướng được phép ở cuối đường</label>
          <select id="road-turns" value={state.roadTurns} onChange={event=>send({type:'roadTurns',value:event.currentTarget.value as GameState['roadTurns']})}>
            <option value="all">Mọi hướng</option><option value="straight">Chỉ đi thẳng</option><option value="left">Chỉ rẽ trái</option><option value="right">Chỉ rẽ phải</option>
          </select>
          <button id="apply-width" className="wide-button" onClick={() => send({ type: 'applyRoad' })}>Áp dụng cho đoạn đường đã chọn</button>
        </div>
      </section>
      <div className="tip-card">
        <Icon name="sparkles" />
        <div>
          <strong>Một thành phố, vô vàn lối đi</strong>
          <p id="tool-hint">{hints[state.tool]}</p>
        </div>
      </div>
    </div>
  );
}
