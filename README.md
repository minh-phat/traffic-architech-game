# Phố Flow

Web game sandbox giao thông 3D, viết bằng Next.js App Router, React, TypeScript và Three.js.

Bản đồ mặc định rộng **4.000 × 3.000 m (12 km²)**, gấp **40 lần diện tích**
bản 600 × 500 m. Giữ khu phố cũ ở trung tâm, nối thêm các khu ngoại vi với
386 đoạn đường và 1.096 nhà. Nút **Xem toàn bản đồ** trên thanh camera mở góc
nhìn toàn vùng; nút đặt lại góc nhìn đưa về trung tâm.

Hình học tĩnh được gộp theo ô 240 m, màu kiến trúc được giữ trong vertex colors,
và Three.js bỏ qua các ô ngoài khung hình. Bóng đổ cập nhật theo vùng camera;
thống kê đường/nhà chỉ tính lại khi sửa bản đồ. Mô phỏng tiếp tục chạy trong
Web Worker, số xe điều chỉnh độc lập với diện tích.

Khi chọn xe, các tia kiểm tra tầm nhìn dùng chỉ mục không gian trên hình học
gốc của từng vật thể. Chúng không dò trực tiếp trên các mesh lớn đã gộp để vẽ;
đất/sông trải toàn bản đồ vì thế không kéo hàng nghìn chi tiết xa vào mỗi tia.
Chỉ mục cũng dùng cho chọn xe và được dựng lại khi sửa hoặc mở bản đồ.

## Chạy trên máy

```sh
npm install
npm run dev
```

Yêu cầu Node.js >= 20.9. Mở http://127.0.0.1:3000.

```sh
npm run build
npm test
npm run typecheck
```

Chạy bản production sau khi build bằng `npm start`. Khi server đang chạy, dùng `npm run test:browser` để kiểm tra giao diện bằng Playwright (cần Chrome).

Next.js App Router render giao diện bằng các component React tại `src/components/game/`: header, sidebar, công cụ xây dựng, giao thông, bảng xe, camera, timeline, thống kê và hướng dẫn. Tất cả nút/input dùng sự kiện JSX và nhận giá trị từ trạng thái React qua `useSyncExternalStore`; không tạo giao diện bằng chuỗi HTML hay sửa DOM trực tiếp.

Hook `src/hooks/use-traffic-game.ts` kết nối component với bộ điều khiển, chỉ khởi tạo mô phỏng và WebGL sau khi mount, đăng ký phím tắt/sự kiện đóng trang và dọn tài nguyên khi unmount. `src/game/game-state.ts` cung cấp các snapshot bất biến và action có kiểu; `src/game/game-controller.ts` quản lý mô phỏng, thao tác bản đồ, camera, lưu/mở bản đồ và vòng lặp WebGL. Snapshot giao diện cập nhật tối đa khoảng 10 lần/giây, thống kê mỗi 0,5 giây; render 3D chạy độc lập.

## Xe tự lái và giao thông hỗn hợp Việt Nam

Hệ thống mới dùng hành lang có hướng với vị trí ngang liên tục. Một phần đường
rộng có thể chứa xe tải và xe máy chạy song song; xe máy không mặc định xem xe
đứng bên cạnh là xe dẫn đầu. Xe xuất phát tại cửa nhà dân cư, nhập đường, đi qua
mạng đường tới nhà đích và rời mô phỏng khi tới cửa. Không tạo xe giữa đường để
bù mật độ. Thanh mật độ là mục tiêu tối đa 10.000 xe, không ép sinh xe vào vị trí
đã bị chiếm; đường tắc hoặc thiếu lối ra có thể khiến số xe thực tế thấp hơn.

### Cơ sở nghiên cứu và phạm vi áp dụng

- [Nghiên cứu chuyển động xe máy phi làn tại TP.HCM](https://journals.sagepub.com/doi/10.3141/2281-10)
  dùng dữ liệu video để mô tả dịch chuyển ngang. Điều này gợi ý không thể chỉ
  dùng một xe dẫn đầu nằm trên tim làn.
- [Traffic conflict assessment for non-lane-based movements of motorcycles](https://www.sciencedirect.com/science/article/pii/S0386111213000265)
  đề xuất mô hình không gian an toàn, lựa chọn xe dẫn đầu và tương tác ngang/dọc.
  Game áp dụng ý tưởng xét thân xe và khoảng trống hai chiều, không sao chép
  tham số thực nghiệm hoặc tuyên bố đã hiệu chỉnh theo dữ liệu Việt Nam.
- [Nghiên cứu xe máy tại vòng xoay Việt Nam](https://www.sciencedirect.com/science/article/pii/S2095756420301422)
  xem xét hành vi vi mô trong dòng xe hỗn hợp. Game tách luồng đang lưu thông
  trong vòng xoay khỏi luồng nhập để quyết định nhường.
- [SUMO Sublane Model](https://sumo.dlr.de/docs/Simulation/SublaneModel.html)
  hỗ trợ xe hai bánh song song và tận dụng bề ngang. Ở đây, vị trí ngang liên tục;
  chỉ một số vị trí ứng viên được đánh giá để giảm chi phí. Chuyển ngang diễn ra
  qua nhiều bước và phụ thuộc quãng đường tiến, nên xe đứng yên không trượt ngang.
- [Luật 36/2024/QH15, Điều 11–15 và 22](https://xaydungchinhsach.chinhphu.vn/toan-van-luat-trat-tu-an-toan-giao-thong-duong-bo-119240909105718285.htm)
  là cơ sở cho đèn, biển, hướng đi và quyền ưu tiên. Game phân biệt điều kiện đủ
  chỗ với quyền được đi; khoảng trống không cho phép bỏ qua tín hiệu.

### Khoảng trống và chuyển động

Mỗi xe có chiều dài, chiều rộng, tốc độ mong muốn, tăng tốc, phanh và thời gian
bám riêng (`SPECS`). Thông số là giá trị thiết kế game, chưa phải kết quả hiệu
chỉnh thực địa: xe máy 0,8 × 2 m; ô tô 1,8 × 3,9 m; xe tải 2,3 × 6,4 m.
Tốc độ mong muốn tối đa mặc định lần lượt khoảng 40, 43 và 29 km/h. Xe giảm tốc
trước cung cong, đường vào nhà và đoạn có giới hạn tốc độ thấp hơn.

Để vượt xe chậm, hệ thống xét bề rộng còn lại, xe trước/sau/bên cạnh, tốc độ tương
đối và thời gian cần dịch ngang. Khoảng hở ngang mong muốn tăng theo tốc độ;
biên mép đường tối thiểu 0,18 m. Xe máy có thể đi cạnh xe tải trên đoạn 5 m,
nhưng không vượt được nếu tổng thân xe cộng biên an toàn lớn hơn bề rộng đường.
Xe vẫn phải phanh nếu có xe khác chắn khoảng trống phía trước. Hệ thống ưu tiên
ứng viên vượt bên trái khi đã xác định xe dẫn đầu; hỗ trợ trường hợp xe trước
báo rẽ trái. Không bắt đầu vượt trên vòng xoay, gần giao lộ, cua gắt hoặc đoạn
có biển cấm vượt. Sau khi qua xe chậm, xe có thể trở về vị trí ngang ưu tiên.

Bám xe dùng giới hạn tốc độ theo khoảng cách, thời gian phản ứng và khả năng
phanh của xe dẫn đầu. Mỗi bước chuyển động còn kiểm tra các hình chữ nhật có
hướng dọc đường quét để ngăn thân xe xuyên nhau. Cầu khác cao độ được tách khỏi
xung đột mặt đất. Đây là mô phỏng vi mô phục vụ game; chưa mô phỏng người đi bộ,
xe ưu tiên, cảnh sát điều khiển, thời tiết, làn dành riêng đầy đủ hay hành vi vi
phạm. Mô hình bám tuyến cũng chưa phải mô phỏng lốp/động lực học xe thực.

### Đèn, biển và giao lộ

- Đèn đỏ/vàng: dừng trước vạch; xe đã qua vạch khi chuyển vàng được thoát giao lộ.
  Hỗ trợ pha riêng cho đi thẳng/rẽ. Đèn đang hoạt động được xét trước biển STOP.
- STOP: dừng hẳn và chờ một giây (tham số game). Nhường đường: xét luồng ưu tiên.
- Đường thường: xét xe bên phải và xung đột khi rẽ trái; vòng xoay: nhường luồng
  đang lưu thông. Khi các nhánh cùng ưu tiên chờ vòng tròn, thứ tự đến và ID ổn
  định phân lượt. Đây là cách phân xử của game, không phải quy định pháp luật.
- Trước khi vào giao lộ, kiểm tra phía ra còn chỗ cho cả thân xe. Các quỹ đạo
  xung đột được xét theo thân xe và khoảng thời gian chiếm chỗ; vùng đã đi qua
  được mở ngay. Xe cùng quỹ đạo vẫn phải giữ khoảng cách.
- Thuộc tính đường hỗ trợ tốc độ, cấm vượt, cấm xe tải, một chiều, mức ưu tiên,
  biển nhường/dừng và hướng rẽ bắt buộc. Các biển có thể chỉnh trong bảng đường.

### Cho nhiều xe cùng qua giao lộ

[Nghiên cứu AIM của Dresner–Stone](https://www.cs.utexas.edu/~pstone/Papers/bib2html-links/JAIR08-dresner.pdf)
đặt chỗ theo không gian–thời gian thay vì cho một xe giữ cả giao lộ.
[SUMO Intersections](https://sumo.dlr.de/userdoc/Simulation/Intersections.html)
tách việc nhường tại điểm cắt, nhập dòng, đèn và tránh chặn giao lộ.
Đây là cơ sở thiết kế; game không triển khai toàn bộ giao thức AIM hoặc bộ điều
khiển tối ưu tập trung trong các công trình này.

Ba phương án đã được cân nhắc:

| Phương án | Chi phí và đánh đổi |
| --- | --- |
| Khóa cả hành lang | Rẻ, nhưng chặn cả xe nhỏ hoặc hướng không thực sự cắt nhau. |
| Lưới ô không gian × thời gian | Chi tiết, nhưng ô nhỏ tốn bộ nhớ và cần cập nhật khi xe phanh/đổi tốc độ. |
| Dải xung đột thân xe + cửa sổ thời gian | Phù hợp hình học đường đã có; cache được và chỉ xét các xe cùng nút. Đây là phương án đang dùng. |

`src/junction-reservations.ts` thực hiện:

1. Lấy quỹ đạo vào–qua–ra, gồm cả đoạn phía sau để xét xe dài. Chân dung thân xe
   phụ thuộc loại xe và vị trí ngang, không lấy toàn bộ bề rộng đường.
2. Lấy mẫu cách 0,75 m, chia vị trí ngang thành bước 0,125 m; cộng biên cho sai
   số lấy mẫu, quay thân và lượng tử hóa. Xe giữ vị trí ngang đã nhận trong khi
   qua giao lộ để không tự đổi sang hành lang khác sau khi được cấp quyền.
3. Tính một lần dải tiến độ có thể xung đột giữa hai chân dung. Hình học được
   đưa về tọa độ cục bộ; các giao lộ giống nhau dùng chung cache. Giới hạn 4.096
   chân dung và 16.384 cặp, không tăng theo mọi cặp xe trong toàn thành phố.
4. Khi xét vào, so thời gian đến sớm nhất với khoảng thoát dự kiến, có biên dự báo
   0,4 giây và khoảng cách thời gian 0,4 giây giữa hai lượt. Vùng đã qua được bỏ ngay; xe dừng/phanh giữ mốc thoát mở, không tự
   mất quyền chiếm chỗ vì hết một timeout. Không giả định xe đang đứng chắc chắn
   sẽ tăng tốc để thoát.
5. Xe cùng tuyến tiếp tục dùng kiểm tra bám/va chạm. Hai hướng đi thẳng đối nhau,
   xe máy song song, hoặc rẽ/đi thẳng từ cùng nhánh được đi đồng thời nếu không
   chiếm cùng vùng xung đột trong cùng khoảng thời gian.
6. Vẫn kiểm tra đèn/biển, khoảng nhận xe đúng vị trí ngang ở phía ra và chuyển
   động thân xe mỗi bước 30 Hz. Xe đang chờ nhưng bị luồng đã nhận quyền chặn lại
   không được giữ một luồng tương thích khác chờ theo. Yêu cầu bị từ chối được
   thử lại sau khoảng 0,12–0,14 giây để giảm chi phí ở hàng xe đứng.

Cửa sổ thời gian là dự báo có đệm, không phải bảo đảm toán học rằng xe sẽ giữ
nguyên tốc độ. Phanh bất ngờ vẫn do kiểm tra hình học 30 Hz xử lý. Hệ thống hiện
còn bảo thủ khi nhiều vùng xung đột rời nhau được gộp thành một dải. Nhiều xe
cùng vào không bảo đảm hết tắc nếu nhánh ra đã đầy hoặc mạng đường tạo vòng chờ.

Tối ưu vòng lặp gồm cấu trúc đối tượng xe cố định (kể cả sau chuyển sang Worker/
tua lại), tái dùng hướng thân xe, truy vấn vùng phía trước thay cho hình vuông
lớn, cache điểm nhận xe và chỉ xét hình học của đối thủ có khả năng được đi
trước. Lưới dùng khóa số ghép tọa độ có dấu, không giới hạn riêng theo một kích
thước bản đồ để tránh trùng ô khi thử mạng lớn.

### Kiến trúc hiệu năng

- `traffic-network.ts`: biên dịch hình học dùng chung, đồ thị có hướng, đoạn nối
  giao lộ và lối vào nhà; cây đường ngắn nhất theo đích/loại xe được dùng lại.
  Cache giới hạn 256 cây và 2.048 hành trình. Không chạy tìm đường cho từng xe mỗi frame.
- `traffic-engine.ts`: mô phỏng cố định 30 Hz, quyết định ngang 5 Hz
  lệch pha theo xe; lưới ô không gian số, danh sách liên kết tái sử dụng, kiểm
  tra hình học chi tiết chỉ với xe gần. Không giảm kiểm tra va chạm của xe ở xa.
- `traffic-worker.ts` và `game/traffic-runtime.ts`: chạy physics trong Web Worker;
  truyền trạng thái bằng Float64Array chuyển quyền sở hữu và tái dùng buffer.
  Chỉ có một yêu cầu đang xử lý; mã thế hệ loại bỏ phản hồi cũ sau reset/rewind.
  Trình duyệt không hỗ trợ Worker có thể chạy dự phòng trên luồng chính.
- `fleet-renderer.ts`: sáu batch instancing cho thân/cabin của ba loại xe; không
  tạo 10.000 cây Object3D. Chỉ xe đang chọn dùng mô hình chi tiết. Bóng thành phố
  tĩnh được cache. Khi chọn xe, đường nối và bảng thông tin hiển thị các xe AI
  thực sự xét để tính tốc độ, đánh lái, nhường giao lộ và tránh va chạm, kèm lý do.
  Dữ liệu do bộ điều khiển ghi lại, truyền qua Worker và lưu trong lịch sử tua lại.
- `vehicle-trajectory-guide.ts` và `vehicle-diagnostics.ts`: khi chọn xe, vẽ tối đa
  60 m lộ trình cùng khung thân xe và đoạn giao lộ đã giữ chỗ. Chỉ xử lý một xe,
  cập nhật tối đa 10 Hz, tối đa 128 mẫu và tái sử dụng các buffer GPU.
  Đây là hình học lộ trình dự kiến, chưa mô phỏng diễn biến giao thông tương lai.
  Bảng xe hiển thị mã nguyên nhân dừng ghi từ engine, tốc độ mục tiêu/thực thi,
  điều kiện tránh, khóa hành lang và xe cản. Nút **Tải chẩn đoán JSON** xuất dữ liệu
  có phiên bản schema, thời gian mô phỏng, tọa độ và đơn vị để phân tích bằng AI.
  Các trường chẩn đoán dạng số được truyền qua Worker và giữ khi tua lại.
- `timeline.ts`: checkpoint dạng số cho đàn xe lớn, giữ tối đa 160.000 trạng thái
  xe và 300 giây. Ở mật độ cao, lịch sử ngắn hơn để chặn tăng bộ nhớ không giới hạn.

### Kiểm chứng và cách đo lại

```sh
npm test
npm run typecheck
npm run build
npm run benchmark:traffic
npm run benchmark:junctions
# Khi npm run dev đang chạy; cần Chrome:
npm run test:browser
node tests/browser-performance.mjs
node tests/browser-performance.mjs http://127.0.0.1:3000 junctions
node tests/browser-region.mjs
node tests/browser-selection-performance.mjs http://127.0.0.1:3000 selection-after --check
```

Benchmark bản đồ thực lưu tại `test-results/region-benchmark.json`, kèm ảnh
trung tâm/toàn vùng/kéo camera. Chrome headless, 1440 × 960, 35–50 xe: khoảng
60 FPS, p95 khung hình 16,7–16,8 ms trong mỗi lượt đo 5 giây. Kết quả này
không đại diện cho mọi thiết bị hoặc mật độ hàng nghìn xe.

Benchmark chọn xe giữ cố định hai xe và tạm dừng mô phỏng để tách riêng chi phí
hiển thị/tầm nhìn. Cùng Chrome 1440 × 960, lỗi cũ giảm từ khoảng 60 xuống 2 FPS
khi chọn xe; sau sửa đạt khoảng 60 FPS cả khi chọn xe với tầm nhìn 50 m.
Script kiểm tra FPS khi chọn giữ ít nhất 85% mức trước khi chọn, và lưu JSON
trong `test-results/`.

Benchmark CPU chạy 1.000/2.000/5.000/10.000 xe trên 100 hành lang một chiều dài
1.500 m, trộn ba loại xe trên mỗi tuyến. Đây là mạng thử 150 km, không có giao
lộ; đo warm-up rồi lấy p50/p95, số xe còn lại và số xe đang chạy. Kết quả lưu
ở `test-results/traffic-benchmark.json`. Benchmark trình duyệt đo tám giây rAF,
đồng thời kiểm tra physics có tiến thời gian, số xe đúng 10.000 và Worker hoạt
động; lưu JSON và ảnh tại `test-results/`. Kịch bản giao lộ, vòng xoay, đèn,
biển, khoảng trống ngang và va chạm được kiểm tra riêng bằng test hồi quy.
Mốc đo đường thẳng trước thay đổi cấp quyền giao lộ, ngày 02/12/2026 trên Apple M4, Node v24.12.0:

| Xe hỗn hợp | CPU p50/bước | CPU p95/bước |
| ---: | ---: | ---: |
| 1.000 | 2,19 ms | 2,80 ms |
| 2.000 | 4,88 ms | 5,58 ms |
| 5.000 | 13,37 ms | 14,40 ms |
| 10.000 | 26,94 ms | 29,43 ms |

Chrome headless ở 1440 × 960 với 10.000 xe đạt khoảng **60 FPS**, p95/p99
khung hình **16,8 ms**, không có frame vượt 33,4 ms trong tám giây đo. Physics
đồng thời tiến 8,03 giây; nhận trạng thái trên main thread khoảng 2,5 ms ở frame
cuối. Kịch bản CPU không gồm giao lộ; kịch bản browser vẽ cả thành phố hiện có
và đàn xe thử. Đây là kết quả cục bộ, không phải cam kết 60 FPS trên mọi thiết bị.

Bài thử giao lộ riêng dùng 20 xe hỗn hợp mỗi ngã tư, có các đầu nhánh quay lại;
chạy 2 giây khởi động rồi đo 8 giây. Kết quả cục bộ mới trên Apple M4:

| Xe | Ngã tư | CPU p50/bước | CPU p95/bước |
| ---: | ---: | ---: | ---: |
| 1.000 | 50 | 1,70 ms | 2,56 ms |
| 5.000 | 250 | 10,16 ms | 13,29 ms |
| 10.000 | 500 | 26,94 ms | 34,75 ms |

Với 10.000 xe/500 ngã tư, Chrome headless đo khoảng **60,05 FPS**, p95 khung
hình **16,7 ms**, không có frame vượt 33,4 ms trong 8 giây. Mô phỏng đồng thời
đi được **7,33 giây**, khoảng **92% thời gian thực**: FPS mượt nhưng tải cực đại
này vẫn có lúc làm physics chậm lại. Không suy ra 30 Hz thời gian thực chỉ từ FPS.
Số lượt hoàn thành cũng phụ thuộc nhánh ra và mật độ; script có lưu cả so sánh
cấp quyền với mô hình hành lang tham chiếu, không giả định cơ chế mới luôn tăng
số chuyến hoàn thành trong mọi thời hạn. Kết quả ở `test-results/junction-benchmark.json`
và `test-results/browser-junctions-benchmark.json`.

FPS không được suy ra từ riêng thời gian CPU; kết quả phụ thuộc GPU, trình duyệt,
mật độ và cấu trúc bản đồ. Mạng đường nhỏ vẫn có thể tắc dù render còn mượt.

## Điều khiển

- **1–8**: khám phá, đường thẳng, đường cong, cầu, vòng xoay, nhà, đèn, tháo dỡ.
- Đường thẳng/cầu: bấm điểm đầu và điểm cuối. Đường cong: thêm điểm điều khiển.
- Bấm đường trong chế độ Khám phá để chỉnh thuộc tính.
- Kéo để xoay camera; giữ Shift khi kéo để di chuyển. Cuộn để thu phóng.
- **Space**: tạm dừng đồng hồ. **Esc**: hủy. **Ctrl/Cmd+Z**: hoàn tác.
- Lưu/mở bản đồ dùng localStorage của trình duyệt.
