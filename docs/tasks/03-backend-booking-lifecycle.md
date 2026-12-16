# Đầu việc 3 — Backend 2 (BE-2): Slot Engine & Booking Lifecycle (Người 3)

> Quay về [Tổng quan phân chia công việc](./README.md).

## 1. Vai trò & Phạm vi sở hữu

Bạn phụ trách **trái tim nghiệp vụ của hệ thống — Deep Module `Booking Lifecycle`** ([02-design.md](../02-design.md#L50)) gồm **14 endpoints**: thuật toán lưới khung giờ 15 phút, giao dịch chống double-booking, chống tự trùng lịch, đổi lịch nguyên tử, tra cứu/liên kết Guest và máy trạng thái cho cả 4 tác nhân.

**Thư mục sở hữu**:
- `server/src/modules/bookings/` (chia rõ `slot-engine.ts`, `state-machine.ts`, `booking-conflict.queries.ts`, `booking.repository.ts`, `booking.service.ts`, `booking.controller.ts`, `booking.routes.ts`).

**Phụ thuộc đầu vào**:
- Từ **Người 1**: `@barbershop/shared`, `pool` / `withTransaction` / `lockBarbersForUpdate`, middlewares (`validate`, `optionalAuth`, `requireAuth`, `requireRole`), `AppError`.
- Từ **BE-1**: interface `BarberAvailabilityPolicy` (từ `server/src/modules/contracts.ts`).

---

## 2. Danh sách 14 Endpoints cần triển khai

### 2.1. Thuật toán lưới khung giờ Trống / Bận (`1 endpoint`)
| Method | Endpoint | Quyền | Yêu cầu triển khai |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/availability` | Public | Query: `serviceId`, `barberId`, `date` (`YYYY-MM-DD`).<br>1. Kiểm tra gói dịch vụ (`is_active = true`) và thợ (`role = 'BARBER'`, `is_active = true`); không tồn tại/đã tắt trả `404 NOT_FOUND`.<br>2. Gọi `BarberAvailabilityPolicy.getEffectiveWorkingWindows(conn, barberId, date)`.<br>3. Đọc các lịch `CONFIRMED`/`IN_PROGRESS` của `barberId` giao cắt ngày `date`.<br>4. Sinh toàn bộ mốc `t` từ `open_time` đến trước `close_time` theo bước cố định **15 phút** và đánh giá đủ **4 điều kiện `BR-03`**:<br>&nbsp;&nbsp;(a) Quán mở cửa (thuộc `work_days`, không nằm trong `shop_holidays`),<br>&nbsp;&nbsp;(b) `[t, t + duration]` nằm trọn trong một khoảng hiệu lực của thợ (đã trừ `barber_time_offs`),<br>&nbsp;&nbsp;(c) `t >= now + min_advance_booking_minutes` và `date <= today + max_advance_booking_days`,<br>&nbsp;&nbsp;(d) `[t, t + duration]` không giao cắt lịch `CONFIRMED`/`IN_PROGRESS` nào của thợ.<br>5. Trả đúng cấu trúc ở [04-api.md](../04-api.md#L52-L69) gồm `status: "AVAILABLE" | "UNAVAILABLE"` và `reason`. |

### 2.2. Đặt lịch, Tra cứu, Đổi/Hủy & Liên kết phía Khách (`8 endpoints`)
| Method | Endpoint | Quyền | Yêu cầu triển khai & Bất biến |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/bookings` | `optionalAuth` (Guest / Customer) | Mở transaction:<br>1. Gọi `lockBarbersForUpdate(conn, [barberId])`; nếu thợ không tồn tại hoặc `is_active = false` → `404`/`422`.<br>2. Đọc `services` với `id = serviceId AND is_active = true`; không có → `404`/`422`.<br>3. Tính `endTime = startTime + duration_minutes`. Kiểm tra `startTime` căn đúng lưới 15 phút, thỏa cửa sổ `[min_advance, max_days]` và gọi `assertIntervalWithinWorkingHours(...)`.<br>4. Kiểm tra giao cắt lịch active của thợ (`idx_bookings_barber_status_time`) → trùng trả **`409 BOOKING_CONFLICT`** (`BR-04`).<br>5. Kiểm tra tự trùng lịch của cùng 1 khách (`BR-08`) theo `customer_phone_number` **và** `customer_id` (nếu đã đăng nhập Customer) → trùng trả **`409 CUSTOMER_OVERLAP`**.<br>6. Sinh `booking_code` duy nhất (ngắn gọn, khó đoán, vd `BB-XXXXXX`, retry nếu hi hữu trùng unique key), chụp snapshot `service_name`, `service_price`, `duration_minutes` (`BR-05`), gắn `customer_id = req.user?.role === 'CUSTOMER' ? req.user.id : null`, chèn `status = 'CONFIRMED'` và commit. Trả `201 Created`. |
| `POST` | `/api/v1/bookings/guest/lookup` | Public (Guest) | Xác thực khớp đồng thời `bookingCode` và `phoneNumber` (`BR-02`). Không khớp trả **`404 GUEST_VERIFICATION_FAILED`** (không tiết lộ mã có tồn tại hay không). Nếu khớp trả chi tiết lịch kèm cờ tính động `canCancel` và `canReschedule` (true khi `status === 'CONFIRMED'` và `now <= start_time - cancel_cutoff_minutes`). |
| `PATCH` | `/api/v1/bookings/guest/reschedule` | Public (Guest) | Xác thực kép `{ bookingCode, phoneNumber }` + thực thi luồng đổi lịch nguyên tử (`BR-09`, xem mục 3). |
| `POST` | `/api/v1/bookings/guest/cancel` | Public (Guest) | Xác thực kép `{ bookingCode, phoneNumber }` + thực thi luồng hủy trước cutoff (`FR-07`). |
| `GET` | `/api/v1/me/bookings` | `requireRole('CUSTOMER')` | Trả toàn bộ lịch có `customer_id = req.user.id`, hỗ trợ lọc `?status=&from=&to=`, kèm cờ `canCancel`/`canReschedule`. |
| `POST` | `/api/v1/me/bookings/link-guest` | `requireRole('CUSTOMER')` | Tìm lịch khớp đồng thời `(bookingCode, phoneNumber)`:<br>- Không khớp → **`404 GUEST_VERIFICATION_FAILED`**.<br>- Đã có `customer_id IS NOT NULL` (thuộc tài khoản khác hoặc đã gắn) → **`409 BOOKING_ALREADY_LINKED`**.<br>- Hợp lệ: `UPDATE bookings SET customer_id = ? WHERE id = ? AND customer_id IS NULL` và trả `200 OK` (`FR-11`). |
| `PATCH` | `/api/v1/me/bookings/:id/reschedule` | `requireRole('CUSTOMER')` | Kiểm tra `booking.customer_id === req.user.id` (sai trả `403 FORBIDDEN`) + thực thi luồng đổi lịch nguyên tử (`BR-09`). |
| `POST` | `/api/v1/me/bookings/:id/cancel` | `requireRole('CUSTOMER')` | Kiểm tra `booking.customer_id === req.user.id` + thực thi luồng hủy trước cutoff (`FR-07`). |

### 2.3. Vận hành lịch phía Barber & Admin (`5 endpoints`)
| Method | Endpoint | Quyền | Yêu cầu triển khai & Bất biến |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/barber/bookings` | `requireRole('BARBER')` | Trả lịch có `barber_id = req.user.id`, lọc theo `?date=&status=`, sắp theo `start_time`. |
| `PATCH` | `/api/v1/barber/bookings/:id/status` | `requireRole('BARBER')` | 1. Nếu payload là `CANCELLED` → chặn ngay **`403 FORBIDDEN_STATUS_TRANSITION`** (`BR-07`).<br>2. Đọc lịch; không thấy → `404 NOT_FOUND`; `booking.barber_id !== req.user.id` → **`403 FORBIDDEN`**.<br>3. Kiểm tra `now >= booking.start_time`; chưa tới giờ → **`409 BOOKING_NOT_STARTED`**.<br>4. Kiểm tra cạnh chuyển hợp lệ của Thợ: `CONFIRMED -> IN_PROGRESS | COMPLETED | NO_SHOW`, `IN_PROGRESS -> COMPLETED`; vi phạm → **`409 INVALID_STATUS_TRANSITION`**.<br>5. Cập nhật trạng thái có điều kiện `WHERE id = ? AND status = ?` và trả `200 OK`. |
| `GET` | `/api/v1/admin/bookings` | `requireRole('ADMIN')` | Trả toàn bộ lịch của quán, hỗ trợ lọc kết hợp `?date=&from=&to=&barberId=&status=&phone=` (kèm tên thợ để UI hiển thị trực tiếp). |
| `PATCH` | `/api/v1/admin/bookings/:id/status` | `requireRole('ADMIN')` | Admin điều chỉnh trạng thái theo máy trạng thái ở [02-design.md](../02-design.md#L59-L79). |
| `POST` | `/api/v1/admin/bookings/:id/cancel` | `requireRole('ADMIN')` | Admin hủy lịch (`CONFIRMED` hoặc `IN_PROGRESS` → `CANCELLED`) **bất kể cutoff**, giải phóng slot ngay (`FR-20`, `TC-27`). Lịch đã ở trạng thái kết thúc trả `409 INVALID_STATUS_TRANSITION`. |

---

## 3. Chi tiết các luồng Transaction nhạy cảm

### 3.1. Luồng Hủy lịch phía Khách (dùng chung Guest & Customer)
1. Kiểm tra `booking.status === 'CONFIRMED'` (khác → `409 INVALID_STATUS_TRANSITION`).
2. Đọc `shop_config.cancel_cutoff_minutes`, kiểm tra `now <= start_time - cancel_cutoff_minutes` (quá hạn → `409 CANCEL_CUTOFF_EXCEEDED`).
3. `UPDATE bookings SET status = 'CANCELLED' WHERE id = ? AND status = 'CONFIRMED'`.

### 3.2. Luồng Đổi lịch Nguyên tử (`BR-09`, `NFR-02`)
Thực thi trọn vẹn trong **1 InnoDB Transaction** duy nhất:
1. Đọc booking hiện tại để lấy `oldBarberId`, `duration_minutes` (giữ nguyên snapshot gói dịch vụ ban đầu), `status`, `start_time`.
2. Gọi `lockBarbersForUpdate(conn, [oldBarberId, newBarberId])` — tự động loại trùng nếu cùng thợ và sắp `id` tăng dần nếu đổi thợ để chống deadlock.
3. Đọc lại booking bên trong transaction; xác nhận `status === 'CONFIRMED'` và còn trước `cancel_cutoff_minutes`.
4. Kiểm tra thợ mới đang `is_active = true`, kiểm tra slot mới `[newStart, newStart + duration_minutes)` thỏa cửa sổ đặt lịch và `assertIntervalWithinWorkingHours(...)`.
5. Kiểm tra không trùng lịch active của `newBarberId` và không tự trùng lịch của khách (`BR-08`), **có `AND id <> booking.id`** để loại trừ chính lịch đang đổi.
6. `UPDATE bookings SET barber_id = ?, start_time = ? WHERE id = ? AND status = 'CONFIRMED'` (cột sinh `end_time` tự cập nhật bởi MySQL) và `COMMIT`. Nếu bất kỳ bước nào lỗi → `ROLLBACK`, lịch cũ còn nguyên vẹn (`TC-13`).

---

## 4. Hợp đồng nội bộ phải cung cấp cho BE-1 (`BookingConflictQueries`)

Export các hàm truy vấn chỉ đọc chạy trên `conn: PoolConnection` (được BE-1 gọi bên trong transaction đã khóa):

1. `findActiveBookingsForBarber(conn, barberId)` — trả danh sách lịch `CONFIRMED`/`IN_PROGRESS` tương lai hoặc đang diễn ra (`end_time > NOW()`) của thợ (dùng cho `PATCH /admin/barbers/:id`).
2. `findActiveBookingsInDate(conn, closedDate)` — trả danh sách lịch `CONFIRMED`/`IN_PROGRESS` giao cắt `[closedDate 00:00:00, (closedDate + 1 ngày) 00:00:00)` (dùng cho `POST /admin/holidays`).
3. `findActiveBookingsOverlappingRange(conn, barberId, startTime, endTime)` — trả danh sách lịch `CONFIRMED`/`IN_PROGRESS` của thợ thỏa `start_time < endTime AND end_time > startTime` (dùng cho `POST /barber/time-offs`).
4. `findFutureActiveBookingsOutsideWeeklySchedule(conn, barberId, newWeeklySchedule, shopConfig)` — kiểm tra mọi lịch `CONFIRMED`/`IN_PROGRESS` của thợ có `end_time > NOW()` xem có lịch nào rơi vào thứ bị tắt (`isWorking = false`) hoặc không nằm trọn trong `[newStartTime, newEndTime]` mới không (dùng cho `PUT /barber/weekly-schedule`).

---

## 5. Tiêu chí hoàn thành (DoD)

- Thuật toán lưới 15 phút tách thành hàm thuần (pure function) để Người 1 viết Unit Test độc lập không cần DB.
- Chạy qua đồng thời 2+ request vào cùng slot không sinh double-booking (`TC-05`).
- **Truy vết kiểm thử phải vượt qua**: `TC-01`..`TC-13`, `TC-15`, `TC-16`, `TC-21`, `TC-22`, `TC-23`, `TC-27` ([05-testing.md](../05-testing.md#L24-L70)).
