import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';

export function GameHeader({ state, send }: GameProps) {
  return (
    <header className="topbar">
      <a className="brand" href="./" aria-label="Phố Flow">
        <Icon name="route" />
        <span>phố<span className="brand-light">flow</span>
          <small>TRAFFIC SANDBOX</small>
        </span>
      </a>
      <span className="header-divider">
      </span>
      <div className="project-name">Thành phố của bạn <span className="tag">SANDBOX</span>
        <small>
          <span className="status-dot">
          </span> <span id="save-status">{state.saveStatus}</span>
        </small>
      </div>
      <div className="header-actions">
        <button id="help" className="plain-button" onClick={() => send({ type: 'help', value: true })}>
          <Icon name="circle-help" />
          <span>Hướng dẫn</span>
        </button>
        <button id="save" className="save-button" onClick={() => send({ type: 'save' })}>
          <Icon name="save" />
          <span>Lưu thành phố</span>
        </button>
      </div>
    </header>
  );
}
