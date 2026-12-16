# 05. Kế hoạch & Kịch bản Kiểm thử (Test Plan & Test Cases)

Tài liệu này xác định chiến lược kiểm thử và bộ kịch bản kiểm thử (Test Cases) nhằm kiểm chứng toàn bộ yêu cầu chức năng (`FR-01`..`FR-20`) và các bất biến cốt lõi (`BR-01`..`BR-10`) được đặc tả tại [01-srs.md](./01-srs.md).

---

## 1. Chiến lược & Phạm vi kiểm thử

| Cấp độ kiểm thử | Mục tiêu | Trọng tâm kiểm chứng |
| :--- | :--- | :--- |
| **Unit Test** | Kiểm tra hàm thuần (pure logic) & Zod schema | Thuật toán sinh lưới khung giờ Trống/Bận (`BR-03`), quy tắc chuyển trạng thái (`BR-07`), tính cutoff hủy/đổi lịch, kiểm tra giao cắt khoảng thời gian. |
| **Integration Test (API + MySQL)** | Kiểm tra luồng đầu-cuối qua Express + MySQL Docker | Xác thực/RBAC, ràng buộc FK/CHECK, snapshot gói dịch vụ, đổi lịch nguyên tử, chặn thu hẹp lịch cố định / đăng ký nghỉ và vô hiệu hóa thợ khi có lịch active. |
| **Concurrency Test** | Kiểm tra tranh chấp đồng thời | Bắn đồng thời nhiều request `POST /api/v1/bookings` vào cùng `(barberId, startTime)` bằng `Promise.all` để xác nhận tối đa 1 lịch thành công (`BR-04`). |
| **E2E / UI Test** | Kiểm tra trải nghiệm trình duyệt thực | Lưới giờ disable đúng các ô Bận, Guest tự lưu và đọc lại lịch từ `localStorage`, liên kết lịch Guest sang Customer, thông báo quá cutoff. |

- **Môi trường kiểm thử chuẩn**: Node.js `>= 22`, MySQL `8.4` qua `docker compose up -d` ([compose.yaml](../compose.yaml)), schema đã áp dụng qua `npm run db:migrate`.

---

## 2. Danh sách Kịch bản Kiểm thử (Test Cases)

*(Cập nhật cột **Kết quả thực tế** và **Trạng thái** trong giai đoạn cài đặt/nghiệm thu).*

### 2.1. Nhóm Lưới khung giờ Trống / Bận & Đặt lịch (`UC-01`, `UC-02`)

| Mã TC | Mô tả kịch bản | Điều kiện / Đầu vào | Kết quả mong đợi | Truy vết | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-01` | Xem lưới giờ ngày mở cửa có lịch cố định, lịch nghỉ theo giờ & lịch sẵn | Quán mở 08:30–20:30, bước cố định 15p, gói 45p, thợ làm cố định 09:00–17:30, nghỉ 12:00–13:30 và có 1 lịch 10:00–10:45 | Chỉ các mốc 15p thỏa `[t, t+45p]` nằm trong lịch cố định, không giao khoảng nghỉ `12:00–13:30` và không giao lịch `10:00–10:45` (vd: `09:00`, `09:15`, `10:45`) là `AVAILABLE`; các mốc còn lại `UNAVAILABLE` và bị disable trên UI. | `FR-03`, `BR-03` | Chưa chạy |
| `TC-02` | Xem lưới giờ vào ngày nghỉ lễ (`shop_holidays`) | Chọn ngày có trong `shop_holidays` | `isShopOpen = false`, hiển thị lý do nghỉ, không có khung giờ nào chọn được. | `FR-03`, `BR-03` | Chưa chạy |
| `TC-03` | Xem lưới giờ quá khứ / sát giờ hơn `min_advance` / vượt `max_days` | Mốc giờ `< now + min_advance_booking_minutes` hoặc ngày `> today + max_advance_booking_days` | Các mốc vi phạm đều ở trạng thái `UNAVAILABLE`, không thể chọn hoặc đặt. | `FR-03`, `BR-03` | Chưa chạy |
| `TC-04` | Guest đặt lịch thành công | Chọn slot `AVAILABLE`, nhập tên + SĐT hợp lệ (chưa đăng nhập) | Trả `201`, `status = CONFIRMED`, `customer_id = NULL`, có `booking_code` duy nhất, lưu snapshot gói; trình duyệt lưu cặp `(bookingCode, phoneNumber)` vào `localStorage`. | `FR-04`, `FR-05`, `BR-05` | Chưa chạy |
| `TC-05` | Chống đặt trùng lịch đồng thời (Concurrency) | Gửi đồng thời 2 request `POST /api/v1/bookings` cùng `barberId`, cùng `startTime` trống bởi 2 SĐT khác nhau | Đúng **1 request trả `201 Created`**, request còn lại trả **`409 BOOKING_CONFLICT`**; DB chỉ có 1 bản ghi lịch cho khung giờ đó. | `NFR-01`, `BR-04` | Chưa chạy |
| `TC-06` | Chặn cùng 1 khách đặt 2 lịch chồng giờ với 2 thợ khác nhau | SĐT `0901234567` đã có lịch 10:00–11:00 với Thợ A; đặt tiếp 10:30–11:00 với Thợ B | Server từ chối **`409 CUSTOMER_OVERLAP`**, không tạo bản ghi thứ 2. | `FR-04`, `BR-08` | Chưa chạy |
| `TC-07` | Đặt lịch với gói hoặc thợ đã bị tắt (`is_active = false`) | Gửi `serviceId` hoặc `barberId` có `is_active = false` | Server từ chối (`404`/`422`), không tạo lịch. | `FR-01`, `FR-02` | Chưa chạy |

### 2.2. Nhóm Tra cứu, Hủy, Đổi lịch & Liên kết tài khoản (`UC-03`, `UC-04`)

| Mã TC | Mô tả kịch bản | Điều kiện / Đầu vào | Kết quả mong đợi | Truy vết | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-08` | Guest tra cứu đúng cặp Mã đặt lịch + SĐT | Gửi `POST /bookings/guest/lookup` khớp cả `bookingCode` và `phoneNumber` | Trả `200 OK` cùng đầy đủ chi tiết lịch và cờ `canCancel` / `canReschedule`. | `FR-06`, `BR-02` | Chưa chạy |
| `TC-09` | Guest tra cứu sai SĐT hoặc chỉ có SĐT | Gửi đúng `bookingCode` nhưng sai `phoneNumber` (hoặc ngược lại) | Server từ chối **`404 GUEST_VERIFICATION_FAILED`**, không rò rỉ dữ liệu lịch. | `FR-06`, `BR-02`, `NFR-05` | Chưa chạy |
| `TC-10` | Khách tự hủy lịch trước ngưỡng cutoff | Lịch `CONFIRMED`, `now <= start_time - cancel_cutoff_minutes` | Trả `200`, `status` chuyển `CANCELLED`; kiểm tra lại `/availability` thấy khung giờ cũ lập tức thành `AVAILABLE`. | `FR-07`, `BR-07` | Chưa chạy |
| `TC-11` | Chặn khách tự hủy / đổi lịch quá cutoff | Lịch `CONFIRMED`, còn ít hơn `cancel_cutoff_minutes` trước giờ hẹn | Server từ chối **`409 CANCEL_CUTOFF_EXCEEDED`**; UI hiển thị hướng dẫn liên hệ quán/Admin. | `FR-07`, `FR-08` | Chưa chạy |
| `TC-12` | Đổi lịch nguyên tử thành công trước cutoff | Chọn khung giờ trống mới hợp lệ trước cutoff | Lịch cập nhật sang `start_time` (và `barber_id`) mới; slot cũ thành `AVAILABLE`, slot mới thành `UNAVAILABLE` nguyên tử. | `FR-08`, `BR-09` | Chưa chạy |
| `TC-13` | Đổi lịch thất bại khi slot mới bị trùng | Slot mới vừa bị người khác đặt | Transaction rollback, trả `409 BOOKING_CONFLICT`, **lịch cũ vẫn còn nguyên vẹn ở trạng thái `CONFIRMED`**. | `FR-08`, `NFR-02`, `BR-09` | Chưa chạy |
| `TC-14` | Đăng ký công khai cố truyền `role: "ADMIN"` | Gửi `POST /auth/register` kèm trường `role: "ADMIN"` | Server bỏ qua hoặc từ chối; tài khoản tạo ra luôn chỉ có `role = 'CUSTOMER'`. | `FR-09`, `BR-01`, `NFR-04` | Chưa chạy |
| `TC-15` | Customer liên kết lịch Guest vào tài khoản | Customer đăng nhập gửi `POST /me/bookings/link-guest` với cặp `bookingCode + phoneNumber` khớp lịch `customer_id IS NULL` | Cập nhật `customer_id = current_user.id`; lịch xuất hiện trong `GET /me/bookings` trên thiết bị khác. | `FR-10`, `FR-11`, `BR-02` | Chưa chạy |
| `TC-16` | Chặn liên kết lịch đã thuộc tài khoản khác | Gửi cặp `bookingCode + phoneNumber` của lịch đã có `customer_id` khác | Server từ chối **`409 BOOKING_ALREADY_LINKED`**. | `FR-11` | Chưa chạy |

### 2.3. Nhóm Nghiệp vụ Thợ cắt tóc (`UC-05`, `UC-06`)

| Mã TC | Mô tả kịch bản | Điều kiện / Đầu vào | Kết quả mong đợi | Truy vết | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-17` | Thợ thiết lập lịch làm cố định hàng tuần áp dụng ngay | Thợ bật T2–T7 (09:00–18:00), tắt CN rồi lưu `PUT /barber/weekly-schedule` | Trả `200`; gọi `GET /availability` cho các ngày T2–T7 trong cửa sổ đặt lịch thấy các khung giờ tự động `AVAILABLE` và ngày CN toàn bộ `UNAVAILABLE` mà không cần đăng ký từng ngày. | `FR-12` | Chưa chạy |
| `TC-18` | Chặn lưu lịch cố định vượt giờ mở cửa quán | Thợ đặt giờ kết thúc 22:00 khi `shop_config.close_time = 20:30` | Server từ chối **`422 SCHEDULE_OUTSIDE_SHOP_HOURS`**. | `FR-12` | Chưa chạy |
| `TC-19` | Chặn thu hẹp / tắt ngày cố định khi vướng lịch tương lai | Thứ 5 tuần tới đang có lịch `CONFIRMED` lúc 16:00–16:45; thợ tắt Thứ 5 hoặc rút giờ kết thúc còn 15:00 | Server từ chối **`409 WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS`**, giữ nguyên lịch cố định cũ. | `FR-12`, `BR-06` | Chưa chạy |
| `TC-20` | Thợ đăng ký nghỉ nguyên ngày / theo khung giờ & chặn khi vướng lịch | (a) Đăng ký nghỉ nguyên ngày không có lịch active → khóa slot ngay; (b) Đăng ký nghỉ sáng 08:30–12:00 vào ngày đang có lịch `CONFIRMED` 10:00–10:45; (c) Hủy lịch nghỉ đã tạo | (a) `201 Created`, toàn bộ slot ngày đó thành `UNAVAILABLE`; (b) Từ chối **`409 TIME_OFF_HAS_ACTIVE_BOOKINGS`**; (c) `204`, slot mở lại theo lịch cố định. | `FR-13`, `BR-06` | Chưa chạy |
| `TC-21` | Thợ cập nhật trạng thái thực hiện hợp lệ từ giờ hẹn trở đi | `now >= start_time`, lịch của chính thợ: `CONFIRMED -> IN_PROGRESS -> COMPLETED` (hoặc `CONFIRMED -> NO_SHOW`) | Cập nhật thành công (`200 OK`). | `FR-15`, `BR-07` | Chưa chạy |
| `TC-22` | Chặn thợ cập nhật trạng thái trước giờ hẹn | `now < start_time`, thợ chuyển sang `IN_PROGRESS`/`NO_SHOW` | Server từ chối **`409 BOOKING_NOT_STARTED`**. | `FR-15`, `BR-07` | Chưa chạy |
| `TC-23` | Chặn thợ chuyển sang `CANCELLED` hoặc sửa lịch của thợ khác | Thợ A gửi `status: "CANCELLED"` hoặc gọi PATCH trên lịch của Thợ B | Server từ chối **`403`** (`FORBIDDEN_STATUS_TRANSITION` / `FORBIDDEN`). | `FR-15`, `BR-07` | Chưa chạy |

### 2.4. Nhóm Quản trị Admin & Toàn vẹn dữ liệu (`UC-07`, `UC-08`, `UC-09`)

| Mã TC | Mô tả kịch bản | Điều kiện / Đầu vào | Kết quả mong đợi | Truy vết | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `TC-24` | Bảo toàn snapshot gói khi Admin sửa giá/tên hoặc tắt gói | Có lịch `CONFIRMED` đặt gói "Cắt gội" 100k / 45p; Admin sửa giá thành 150k / 60p rồi đặt `is_active = false` | Lịch đã đặt vẫn giữ nguyên `service_name = "Cắt gội"`, `service_price = 100000`, `duration_minutes = 45`, `end_time` không đổi; gói bị ẩn khỏi danh sách đặt mới. | `FR-18`, `BR-05`, `NFR-03` | Chưa chạy |
| `TC-25` | Chặn Admin vô hiệu hóa thợ đang còn lịch hoạt động | Thợ A có 1 lịch `CONFIRMED`; Admin gửi `PATCH /admin/barbers/:id { isActive: false }` | Server từ chối **`409 BARBER_HAS_ACTIVE_BOOKINGS`**. Sau khi Admin hủy lịch đó rồi gửi lại thì thành công. | `FR-19`, `FR-20`, `BR-06` | Chưa chạy |
| `TC-26` | Chặn Admin thêm ngày nghỉ vào ngày còn lịch hoạt động | Ngày `2026-12-25` có 1 lịch `CONFIRMED`; Admin gửi `POST /admin/holidays` cho ngày đó | Server từ chối **`409 HOLIDAY_HAS_ACTIVE_BOOKINGS`**. Sau khi Admin hủy hết lịch ngày đó thì thêm thành công. | `FR-17`, `FR-20`, `BR-06` | Chưa chạy |
| `TC-27` | Admin hủy lịch bất kể cutoff | Lịch `CONFIRMED` đã quá cutoff của khách; Admin gọi `POST /admin/bookings/:id/cancel` | Thành công (`200`), trạng thái thành `CANCELLED`, giải phóng slot. | `FR-20`, `BR-07` | Chưa chạy |
| `TC-28` | Kiểm soát phân quyền RBAC trên API Admin | Customer hoặc Barber gọi `PUT /admin/shop-config` hoặc `POST /admin/barbers` | Server từ chối **`403 Forbidden`**. | `NFR-04`, `BR-01` | Chưa chạy |
