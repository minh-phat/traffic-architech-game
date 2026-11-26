import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';
import { BuildPanel } from './build-panel';
import { TrafficPanel } from './traffic-panel';

export function Sidebar({ state, send }: GameProps) {
  return (
    <aside className="sidebar">
      <div className="section-heading">
        <span>XƯỞNG THÀNH PHỐ</span>
        <Icon name="sliders-horizontal" />
      </div>
      <h1>Mọi hành trình<br />bắt đầu từ một con đường.</h1>
      <p className="intro">Vẽ đường. Kết nối. Để thành phố chuyển động.</p>
      <div className="tabs">
        <button id="tab-build" className={state.tab === 'build' ? 'active' : ''} onClick={() => send({ type: 'tab', value: 'build' })}>
          <Icon name="blocks" /> Xây dựng</button>
        <button id="tab-traffic" className={state.tab === 'traffic' ? 'active' : ''} onClick={() => send({ type: 'tab', value: 'traffic' })}>
          <Icon name="car-front" /> Giao thông</button>
      </div>
      <BuildPanel state={state} send={send} />
      <TrafficPanel state={state} send={send} />
      <div className="sidebar-bottom">
        <button id="undo" title="Hoàn tác (Ctrl+Z)" onClick={() => send({ type: 'undo' })}>
          <Icon name="undo-2" /> Hoàn tác</button>
        <button id="load" title="Tải bản đồ đã lưu" onClick={() => send({ type: 'load' })}>
          <Icon name="folder-open" /> Mở bản lưu</button>
      </div>
    </aside>
  );
}
