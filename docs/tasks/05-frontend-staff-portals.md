# Đầu việc 5 — Frontend 2 (FE-2): Barber Portal & Admin Portal (Người 5)

> Quay về [Tổng quan phân chia công việc](./README.md).

## 1. Vai trò & Phạm vi sở hữu

Bạn phụ trách toàn bộ **giao diện vận hành nội bộ quán** cho 2 vai trò `BARBER` và `ADMIN` (**6 màn hình**) theo Sitemap tại [02-design.md](../02-design.md#L307-L318).

**Thư mục sở hữu**:
- `client/src/features/barber/**` (2 màn hình Barber Portal)
- `client/src/features/admin/**` (4 màn hình Admin Portal)

**Phụ thuộc đầu vào**:
- Từ **Người 1**: `@barbershop/shared` (Zod schemas, types, `ERROR_CODES`, enums).
- Từ **FE-1**: khung `client/` gồm `apiClient`, `AuthContext`, `ProtectedRoute`, `AppLayout`, `format.ts`, UI primitives (`BookingStatusBadge`, `ErrorBanner`, `ConfirmModal`, `LoadingSpinner`, `EmptyState`).

---

## 2. Cổng Thợ cắt tóc — Barber Portal (`2 màn hình`, `allowedRoles={['BARBER']}`)

### 2.1. Danh sách lịch hẹn được giao `/barber/bookings` (`FR-14`, `FR-15`)
- [ ] Gọi `GET /api/v1/barber/bookings` kèm bộ lọc theo **ngày** (mặc định hôm nay) và **trạng thái** (`Tất cả`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `NO_SHOW`, `CANCELLED`).
- [ ] Hiển thị bảng/thẻ lịch hẹn rõ ràng: khung giờ (`startTime`–`endTime`), mã lịch, tên khách, SĐT, gói dịch vụ (snapshot tên, giá, thời lượng), ghi chú của khách cho thợ (`note`), và `BookingStatusBadge`.
- [ ] Các nút chuyển trạng thái gọi `PATCH /api/v1/barber/bookings/:id/status` đúng theo máy trạng thái của Thợ (`BR-07`):
  - Khi `CONFIRMED`: hiển thị nút **"Bắt đầu làm"** (`IN_PROGRESS`), **"Hoàn thành"** (`COMPLETED`), **"Khách không đến"** (`NO_SHOW`).
  - Khi `IN_PROGRESS`: hiển thị nút **"Hoàn thành"** (`COMPLETED`).
  - **Tuyệt đối không hiển thị nút Hủy (`CANCELLED`)** cho Thợ.
  - Khi nhận lỗi `409 BOOKING_NOT_STARTED`: hiển thị thông báo rõ chỉ được cập nhật trạng thái từ giờ hẹn trở đi.

### 2.2. Lịch làm cố định & Đăng ký nghỉ `/barber/schedule` (`FR-12`, `FR-13`)
- [ ] **Phần 1 — Lịch làm cố định hàng tuần (`MON`–`SUN`)**:
  - Tải đồng thời `GET /api/v1/barber/weekly-schedule` và `GET /api/v1/shop/info` (để hiển thị khung giờ mở cửa của quán làm mốc tham chiếu).
  - Giao diện 7 hàng từ Thứ 2 đến Chủ nhật: công tắc bật/tắt `isWorking`, ô chọn `startTime` & `endTime` (disable khi `isWorking = false`).
  - Nút tiện ích **"Áp theo giờ mở cửa quán"**: điền nhanh `openTime`–`closeTime` của quán cho các ngày thuộc `shop.workDays` và tắt các ngày quán nghỉ.
  - Nút Lưu gọi `PUT /api/v1/barber/weekly-schedule`:
    - Xử lý `422 SCHEDULE_OUTSIDE_SHOP_HOURS`: chỉ rõ giờ vượt khung giờ mở cửa quán.
    - Xử lý `409 WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS`: hiển thị rõ danh sách các lịch hẹn tương lai bị ảnh hưởng (nếu server trả trong `details`) và hướng dẫn liên hệ Admin xử lý/hủy lịch trước (`BR-06`).
- [ ] **Phần 2 — Đăng ký & quản lý lịch nghỉ ngoại lệ (`barber_time_offs`)**:
  - Tải danh sách lịch nghỉ qua `GET /api/v1/barber/time-offs`.
  - Form **"Đăng ký nghỉ"**:
    - Giữ mặc định toggle **"Nghỉ cả ngày"** (`isFullDay = true`): nhập `startDate`, `endDate`, `reason` (tùy chọn).
    - Khi tắt toggle (`isFullDay = false`): nhập `date`, `startTime`, `endTime`, `reason` (tùy chọn).
    - Gọi `POST /api/v1/barber/time-offs`; xử lý rõ `409 TIME_OFF_OVERLAP` và `409 TIME_OFF_HAS_ACTIVE_BOOKINGS` (kèm thông báo liên hệ Admin xử lý lịch vướng trước).
  - Danh sách lịch nghỉ đã tạo kèm nút **"Hủy lịch nghỉ"** (`ConfirmModal` → `DELETE /api/v1/barber/time-offs/:id`) để mở lại slot ngay lập tức.

---

## 3. Cổng Quản trị — Admin Portal (`4 màn hình`, `allowedRoles={['ADMIN']}`)

### 3.1. Điều phối toàn bộ lịch hẹn `/admin/bookings` (`FR-20`)
- [ ] Gọi `GET /api/v1/admin/bookings` và `GET /api/v1/admin/barbers` (để đổ dropdown chọn thợ).
- [ ] Thanh bộ lọc đa tiêu chí hỗ trợ đồng bộ qua URL search params (để điều hướng nhanh từ các cảnh báo xung đột `409` ở trang Barbers / Holidays):
  - `date` (1 ngày cụ thể) hoặc khoảng `from`–`to`, `barberId`, `status`, `phone` (tìm theo SĐT khách).
- [ ] Thao tác trên từng lịch hẹn:
  - Điều chỉnh trạng thái thực hiện (`PATCH /api/v1/admin/bookings/:id/status`).
  - Nút **"Hủy lịch"** (dành cho lịch `CONFIRMED` hoặc `IN_PROGRESS`, hoạt động bất kể cutoff — `TC-27`) mở `ConfirmModal` → gọi `POST /api/v1/admin/bookings/:id/cancel` và làm mới bảng.

### 3.2. Quản lý danh mục gói dịch vụ `/admin/services` (`FR-18`)
- [ ] Gọi `GET /api/v1/admin/services` hiển thị cả gói đang mở và đã tắt.
- [ ] Modal/Form **Tạo gói mới** (`POST /api/v1/admin/services`) và **Chỉnh sửa** (`PATCH /api/v1/admin/services/:id`):
  - Validate bằng `@barbershop/shared`: `name`, `description` (tùy chọn), `price` (VND nguyên không âm), `durationMinutes` (bội số của 15 phút: gợi ý chọn 15, 30, 45, 60, 75, 90...).
  - Ghi chú nhẹ cho Admin: sửa/tắt gói không làm thay đổi thông tin các lịch đã đặt trước đó (`BR-05`).
- [ ] Nút bật/tắt nhanh `isActive` trực tiếp trên từng dòng.

### 3.3. Quản lý tài khoản Thợ `/admin/barbers` (`FR-19`)
- [ ] Gọi `GET /api/v1/admin/barbers` hiển thị danh sách thợ (họ tên, SĐT, trạng thái hoạt động).
- [ ] Modal/Form **Tạo tài khoản Thợ mới** (`POST /api/v1/admin/barbers` gồm `name`, `phoneNumber`, `password`), xử lý lỗi `409 PHONE_ALREADY_EXISTS`.
- [ ] Cho phép sửa tên và bật/tắt `isActive` (`PATCH /api/v1/admin/barbers/:id`):
  - Khi tắt thợ bị chặn **`409 BARBER_HAS_ACTIVE_BOOKINGS`**: hiển thị cảnh báo rõ ràng và nút dẫn trực tiếp sang `/admin/bookings?barberId=<id>&status=CONFIRMED` để Admin xem và hủy lịch vướng trước (`TC-25`).

### 3.4. Cấu hình quán & Ngày nghỉ lễ `/admin/config` (`FR-16`, `FR-17`)
- [ ] **Khu vực 1 — Cấu hình quán (`shop_config`)**:
  - Tải `GET /api/v1/admin/shop-config`, cho chỉnh `openTime`, `closeTime`, tập `workDays` (checkbox Thứ 2 – CN), `cancelCutoffMinutes`, `minAdvanceBookingMinutes`, `maxAdvanceBookingDays`.
  - Validate bằng `@barbershop/shared` (`closeTime > openTime`, `maxAdvanceBookingDays > 0`) và lưu qua `PUT /api/v1/admin/shop-config`.
- [ ] **Khu vực 2 — Ngày nghỉ lễ / Đóng cửa (`shop_holidays`)**:
  - Tải `GET /api/v1/admin/holidays`, form thêm ngày nghỉ (`closedDate`, `reason`) gọi `POST /api/v1/admin/holidays`, và nút xóa (`DELETE /api/v1/admin/holidays/:closedDate`).
  - Khi thêm ngày nghỉ bị chặn **`409 HOLIDAY_HAS_ACTIVE_BOOKINGS`**: hiển thị cảnh báo và nút dẫn trực tiếp sang `/admin/bookings?date=<closedDate>` để Admin hủy các lịch trong ngày đó trước (`TC-26`).

---

## 4. Tiêu chí hoàn thành (DoD)

- Tất cả màn hình đều dùng `apiClient`, `AuthContext`, `ProtectedRoute`, `BookingStatusBadge` và component nền từ FE-1 (không tạo HTTP client hay CSS rời rạc).
- Hoạt động mượt trên cả desktop và mobile (`NFR-06`), đặc biệt là bảng lịch hẹn của Thợ (thợ thường mở trên điện thoại tại ghế cắt).
- Xử lý rõ ràng mọi mã lỗi nghiệp vụ `409` / `422` (`SCHEDULE_OUTSIDE_SHOP_HOURS`, `WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS`, `TIME_OFF_OVERLAP`, `TIME_OFF_HAS_ACTIVE_BOOKINGS`, `BOOKING_NOT_STARTED`, `BARBER_HAS_ACTIVE_BOOKINGS`, `HOLIDAY_HAS_ACTIVE_BOOKINGS`).
- `npm run typecheck && npm run build` trên `client/` xanh; kiểm tra đầu-cuối đạt luồng UI tương ứng `TC-17`..`TC-28`.
