import type { GameProps } from '../../game/game-state';
import { Icon } from './icon';
import { useEffect, useRef } from 'react';

export function HelpDialog({ state, send }: GameProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (state.helpOpen && !dialog.open) dialog.showModal();
    if (!state.helpOpen && dialog.open) dialog.close();
  }, [state.helpOpen]);
  return (
    <dialog ref={dialogRef} onCancel={event => { event.preventDefault(); send({ type: 'help', value: false }); }} onClose={() => send({ type: 'help', value: false })} onClick={event => { if (event.target === event.currentTarget) send({ type: 'help', value: false }); }} id="help-dialog">
      <button className="dialog-close" id="close-help" aria-label="Đóng" onClick={() => send({ type: 'help', value: false })}>
        <Icon name="x" />
      </button>
      <span className="eyebrow">CHÀO MỪNG ĐẾN PHỐ FLOW</span>
      <h2>Thành phố trong tay bạn.</h2>
      <p>Không điểm số. Không giới hạn ngân sách.<br />Chỉ có bạn và những con đường đầy khả năng.</p>
      <div className="help-steps">
        <div>
          <b>01</b>
          <span>
            <strong>Vẽ một con đường</strong>Chọn đường thẳng hoặc cầu: bấm điểm đầu, rồi điểm cuối. Đường cong: chọn điểm đầu, điểm cuối, rồi điểm uốn. Đường tự nối khi chạm hoặc giao nhau cùng cao độ.</span>
        </div>
        <div>
          <b>02</b>
          <span>
            <strong>Thổi sự sống vào khu phố</strong>Đặt nhà cạnh đường, cách mép ít nhất 4 m. Đặt vòng xoay tại giao lộ hoặc đèn tín hiệu để điều tiết.</span>
        </div>
        <div>
          <b>03</b>
          <span>
            <strong>Tìm nhịp chảy của riêng bạn</strong>Chỉnh bề rộng mỗi chiều từ 3–10 m, thêm nhánh đường và quan sát. Chọn Khám phá rồi bấm một đường để đổi bề rộng. Tab Giao thông cho phép chọn loại xe và đặt mục tiêu đến 10.000 xe. Xe xuất phát từ nhà, có điểm đến và chờ khi đường chật.</span>
        </div>
      </div>
      <div className="help-keys">
        <span>Nút ↶ ↷ xoay 45° · ↑ ↓ chỉnh góc cao/thấp</span>
        <span>Chế độ xoay: kéo để nhìn quanh · Shift + kéo để di chuyển</span>
        <span>Cảm ứng: một ngón kéo · hai ngón thu phóng và xoay</span>
        <span>
          <kbd>1</kbd>–<kbd>8</kbd> Công cụ</span>
        <span>
          <kbd>Space</kbd> Tạm dừng</span>
        <span>
          <kbd>Esc</kbd> Hủy vẽ</span>
        <span>
          <kbd>Ctrl Z</kbd> Hoàn tác</span>
      </div>
      <button id="start-building" className="save-button" onClick={() => send({ type: 'help', value: false })}>Bắt đầu khám phá <Icon name="arrow-up-right" />
      </button>
      <p className="local-note">Bản đồ được lưu trên trình duyệt hiện tại. Các thay đổi đường sá khởi động lại lượt xe để cập nhật hành trình.</p>
    </dialog>
  );
}
