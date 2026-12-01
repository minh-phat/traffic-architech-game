import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';

export function StatsBar({ state, send }: GameProps) {
  return (
    <footer className="statsbar">
      <div className="stat-item">
        <span className="stat-icon mint">
          <Icon name="car-front" />
        </span>
        <div>
          <span>Đang lưu thông</span>
          <strong id="stat-vehicles">{state.stats.vehicles}<small> phương tiện</small>
          </strong>
        </div>
      </div>
      <div className="stat-item">
        <span className="stat-icon blue">
          <Icon name="route" />
        </span>
        <div>
          <span>Mạng lưới đường</span>
          <strong id="stat-roads">{state.stats.roads.toLocaleString('vi-VN')}<small> m</small>
          </strong>
        </div>
      </div>
      <div className="stat-item">
        <span className="stat-icon peach">
          <Icon name="house" />
        </span>
        <div>
          <span>Nhà đã kết nối</span>
          <strong id="stat-houses">{state.stats.houses}<small> ngôi nhà</small>
          </strong>
        </div>
      </div>
      <div className="stat-item">
        <span className="stat-icon lavender">
          <Icon name="activity" />
        </span>
        <div>
          <span>Lưu thông</span>
          <strong id="stat-flow">{state.stats.flow}<small> % đang chạy</small>
          </strong>
        </div>
      </div>
      <div className="stat-item" title="Số khung hình game mỗi giây, lấy trung bình trong một giây">
        <div>
          <span>Khung hình</span>
          <strong id="stat-fps">{state.fps ?? '—'}<small> FPS</small></strong>
        </div>
      </div>
      <div className="completed">
        <span className="status-dot">
        </span>
        <span id="stat-completed">{`${state.stats.completed} hành trình hoàn thành`}</span>
      </div>
    </footer>
  );
}
