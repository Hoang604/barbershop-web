# barbershop-web

Website quản lý và đặt lịch cho tiệm cắt tóc (Node.js, Express, React).

---

## Đặc tả bài toán (Problem Space Specification)

- **Specification Level**: **Problem space** — Đặc tả các yêu cầu, tác nhân, hành vi quan sát từ bên ngoài hệ thống, các bất biến (invariants) và điều kiện lỗi mà mọi bản cài đặt hợp lệ phải thỏa mãn; không ràng buộc thiết kế nội bộ, lược đồ cơ sở dữ liệu, cấu trúc API hay cách tổ chức code.

---

### 1. Các quyết định đã chốt (Locked Decisions)

1. **Hệ thống mục tiêu & Stack công nghệ**
   - Website cho tiệm cắt tóc xây dựng trên **Node.js**, **Express** và **React** (tương thích cấu hình hiện tại trong `package.json`: `"type": "module"`, `"react": "^19.3.1"`, package manager `pnpm` `^11.5.2`).
2. **Các tác nhân chính (Actors)**
   - **Admin**: quản lý quán.
   - **Thợ (Barber)**: đăng ký giờ làm, xem lịch hẹn được giao và cập nhật trạng thái thực hiện lịch hẹn của chính mình.
   - **Khách hàng (Customer)**: đặt lịch, chọn gói dịch vụ, chọn thợ, tra cứu/hủy/đổi lịch.
3. **Phạm vi quán**
   - **1 cơ sở duy nhất (Single shop)**: toàn bộ giờ mở cửa, ngày nghỉ, danh mục gói, danh sách thợ và lịch hẹn thuộc về một tiệm duy nhất, không có bước chọn chi nhánh.
4. **Định danh khách hàng & Quyền truy cập đặt lịch**
   - **Hỗ trợ cả Guest và tùy chọn tài khoản (Customer Account)**:
     - Khách không đăng nhập (**Guest**) có thể đặt lịch nhanh bằng thông tin liên hệ (tên, SĐT); trình duyệt tự động lưu thông tin tra cứu lịch vừa đặt (qua `localStorage`) để khách quay lại trên cùng trình duyệt vẫn xem/hủy/đổi được mà không cần nhớ mã.
     - Khách có thể đăng ký/đăng nhập tài khoản để lưu và quản lý lịch sử đặt lịch xuyên thiết bị.
     - Hỗ trợ liên kết lịch hẹn đã đặt dưới dạng Guest vào tài khoản khách hàng (tự động gợi ý từ các lịch đã lưu trên trình duyệt hiện tại hoặc nhập thủ công số điện thoại và mã đặt lịch/xác nhận).
5. **Mô hình thanh toán**
   - **Chỉ thanh toán tại quán (Pay at shop)**: website hiển thị giá từng gói và ước tính chi phí của lịch hẹn; không có luồng thanh toán online, giữ cọc, lỗi giao dịch hay hoàn tiền.
6. **Cơ chế đăng ký giờ làm của thợ**
   - **Thợ tự đăng ký và áp dụng ngay**: ca làm việc thợ đăng ký nằm trong khung giờ mở cửa của quán sẽ mở ngay các slot cho khách đặt mà không cần Admin duyệt.
7. **Cơ chế xác nhận lịch hẹn**
   - **Tự động xác nhận ngay (Instant auto-confirm)**: lịch đặt được xác nhận tức thì tại thời điểm đặt nếu khung giờ còn trống, đảm bảo không trùng lịch cho cùng một thợ.
8. **Quy tắc chọn gói dịch vụ & thợ**
   - **1 gói dịch vụ cố định + bắt buộc chọn 1 thợ cụ thể** cho mỗi lần đặt lịch (mỗi gói có thời lượng cố định).
9. **Hiển thị trạng thái rảnh/bận & Ràng buộc chọn giờ**
   - Tại bước chọn khung giờ (theo gói, thợ và ngày đã chọn), giao diện phải **hiển thị rõ cả các khung giờ rảnh ("trống") lẫn các khung giờ bận/không khả dụng ("bận")** để người dùng nhìn thấy toàn cảnh lịch trình của thợ.
   - Hệ thống **chỉ cho phép chọn các khung giờ trống**; mọi khung giờ bận/ngoài ca/quá giờ hiện tại đều ở trạng thái không thể chọn.
10. **Kênh thông báo**
    - **Chỉ trên Web (Web UI + mã đặt lịch lưu trên trình duyệt)**: xác nhận và mã đặt lịch hiển thị trực tiếp trên màn hình sau khi đặt đồng thời tự động lưu vào `localStorage` của trình duyệt hiện tại; khách đã đăng nhập, thợ và Admin xem cập nhật trạng thái trực tiếp trên web, không gửi Email, SMS hay Zalo.
11. **Chính sách hủy và đổi lịch của khách hàng**
    - Khách hàng được **tự hủy hoặc đổi lịch trước thời hạn tối thiểu do Admin cấu hình** (ví dụ: trước X giờ so với giờ hẹn); thao tác hợp lệ sẽ giải phóng slot cũ ngay lập tức.
    - Quá thời hạn tối thiểu này, hệ thống **chặn tự hủy/đổi trên web** và yêu cầu khách liên hệ trực tiếp với quán/Admin.
12. **Xử lý xung đột khi thợ sửa/hủy ca làm (v1)**
    - Ở phiên bản **v1**, hệ thống **chặn thợ tự sửa thu hẹp hoặc hủy ca làm** nếu ca đó đang có lịch hẹn hoạt động (`confirmed` / `in_progress`) của khách. Admin phải xử lý/hủy các lịch bị ảnh hưởng trước nếu cần gỡ ca.
    - *(Ghi chú mở rộng cho v2)*: Bổ sung cơ chế chuyển lịch / chuyển thợ khi thợ thay đổi ca.
13. **Vai trò của thợ đối với lịch hẹn**
    - **Thợ** đăng ký/quản lý ca làm, xem danh sách lịch hẹn được giao và **tự cập nhật trạng thái thực hiện** (`confirmed -> in_progress`, `confirmed/in_progress -> completed`, `confirmed -> no_show`) **chỉ cho lịch của chính mình** và **chỉ từ thời điểm giờ hẹn bắt đầu trở đi**; thợ **không** được tự chuyển lịch sang `cancelled` (tránh lách quy tắc chặn sửa/hủy ca ở mục 12).
    - **Admin** giữ quyền xem, cập nhật/điều chỉnh lại trạng thái thực hiện (khi cần) và là người duy nhất phía quán có quyền hủy (`cancelled`) lịch hẹn.
14. **Quan hệ giữa thợ và gói dịch vụ**
    - **Mọi thợ đang hoạt động đều làm được mọi gói dịch vụ** đang mở của quán (không có ma trận giới hạn gói theo từng thợ).
15. **Phạm vi nghiệp vụ của Admin**
    - **Quản lý cấu hình quán & lịch đặt online**: quản lý giờ mở cửa, ngày nghỉ, danh mục gói dịch vụ (tên, mô tả, giá, thời lượng, trạng thái bật/tắt), tài khoản/trạng thái hoạt động của thợ, ngưỡng thời gian cho phép hủy/đổi lịch, và toàn bộ lịch khách đặt online (xem, điều chỉnh trạng thái, hủy lịch).
    - Không bao gồm tạo lịch walk-in/POS tại quầy và không bao gồm báo cáo thống kê doanh thu trong phạm vi v1.

---

### 2. Các giả định & Ràng buộc suy dẫn (Assumptions & Invariants)

1. **Cấp phát tài khoản đặc quyền (Account Provisioning)**
   - Chỉ Admin mới có quyền tạo, kích hoạt, vô hiệu hóa tài khoản Thợ hoặc cấp quyền Admin; luồng đăng ký công khai chỉ tạo tài khoản Khách hàng.
2. **Xác thực tra cứu/hủy/đổi và liên kết lịch của Guest**
   - Vì không có kênh Email/SMS/Zalo để gửi OTP, ở phía hệ thống mọi thao tác của Guest gồm tra cứu chi tiết lịch, hủy/đổi lịch trước hạn và liên kết lịch Guest vào tài khoản khách hàng đều bắt buộc khớp **cả Mã đặt lịch duy nhất lẫn Số điện thoại** đã dùng khi đặt (không cho phép xem hoặc sửa lịch chỉ bằng số điện thoại).
   - Để tránh việc khách phải tự ghi nhớ mã, sau khi đặt lịch thành công trình duyệt tự động lưu cặp thông tin tra cứu (`mã đặt lịch`, `SĐT`) vào `localStorage` để tự động hiển thị và cho phép thao tác lại khi khách quay lại trên cùng trình duyệt/thiết bị.
   - Khi đổi thiết bị/trình duyệt hoặc đã xóa dữ liệu trình duyệt, khách nhập thủ công **Mã đặt lịch + SĐT** để tra cứu/thao tác; nếu làm mất mã đặt lịch thì liên hệ Admin.
3. **Bất biến tính khung giờ trống ("Trống" vs "Bận")**
   - Với bộ `(gói dịch vụ, thợ, ngày)`, một mốc giờ bắt đầu `t` trên lưới hiển thị của quán chỉ được đánh dấu **trống (cho phép chọn)** khi và chỉ khi thỏa mãn đồng thời:
     1. Ngày đó quán mở cửa (không nằm trong danh sách ngày nghỉ/đóng cửa).
     2. Toàn bộ khoảng `[t, t + thời_lượng_gói]` nằm trọn trong ca làm việc đã đăng ký của thợ và trong giờ mở cửa của quán.
     3. Mốc `t` thỏa mãn thời gian đặt trước tối thiểu và nằm trong cửa sổ đặt lịch tối đa (do Admin cấu hình, không nằm trong quá khứ).
     4. Khoảng `[t, t + thời_lượng_gói]` không giao cắt với bất kỳ lịch hẹn đang hoạt động nào (`confirmed`, `in_progress`) của thợ đó.
   - Mọi mốc giờ trên lưới hiển thị vi phạm bất kỳ điều kiện nào ở trên đều hiển thị là **bận / không khả dụng** và bị vô hiệu hóa chọn.
4. **Bất biến đồng thời & Chống trùng lịch (Anti-Double-Booking)**
   - Nếu hai khách hàng cùng đặt một khung giờ trống của cùng một thợ tại cùng thời điểm, tối đa **1 lịch thành công**; yêu cầu còn lại phải bị từ chối rõ ràng với lỗi khung giờ vừa được đặt và làm mới danh sách giờ trống/bận.
5. **Toàn vẹn dữ liệu lịch sử khi thay đổi gói, thợ hoặc ngày nghỉ**
   - Mỗi lịch hẹn khi xác nhận lưu lại bản chụp (snapshot) tên gói, giá và thời lượng tại thời điểm đặt; việc Admin chỉnh sửa hoặc ẩn gói dịch vụ sau đó không làm thay đổi giá/thời lượng hay hủy các lịch đã xác nhận trước đó.
   - Việc vô hiệu hóa thợ hoặc thêm ngày nghỉ của quán không được tự ý làm "mồ côi" các lịch hẹn đang hoạt động (hệ thống chặn thao tác hoặc buộc Admin xử lý/hủy rõ ràng các lịch bị ảnh hưởng).
6. **Vòng đời trạng thái lịch hẹn & Chống tự trùng lịch của cùng một khách**
   - Các trạng thái hợp lệ của lịch hẹn gồm: `confirmed` (khởi tạo mặc định), `in_progress`, và các trạng thái kết thúc `completed` / `no_show` / `cancelled`. Việc chuyển trạng thái thực hiện (`in_progress`, `completed`, `no_show`) do Thợ phụ trách lịch đó thực hiện từ giờ hẹn trở đi hoặc do Admin điều chỉnh; việc chuyển sang `cancelled` chỉ do Khách hàng thực hiện trước cutoff hoặc do Admin thực hiện.
   - Khi đổi lịch hợp lệ (trước cutoff), hệ thống giữ khung giờ mới và giải phóng khung giờ cũ một cách nguyên tử (atomic).
   - Một khách hàng (cùng tài khoản hoặc cùng số điện thoại) không được giữ đồng thời hai lịch hẹn đang hoạt động có thời gian chồng chéo nhau.

---

### 3. Khởi chạy phát triển (Local Setup)

- **Yêu cầu:** Node.js `>= 22`, `npm`, và Docker (chạy MySQL qua `compose.yaml`).
- **Ngôn ngữ:** Cả `server/` và `client/` cấu hình TypeScript (`allowJs: true`, ESM) nên có thể viết song song `.ts`/`.tsx` và `.js`/`.jsx` (ESM).

```bash
# 1. Tạo file biến môi trường từ mẫu
cp .env.example .env

# 2. Khởi động MySQL bằng Docker (mở port 3306 ra host)
docker compose up -d

# 3. Cài dependencies cho cả workspace (client + server)
npm install

# 4. Chạy dev cả server (port 3000) và client (port 5173)
npm run dev
```
