# Đầu việc 2 — Backend 1 (BE-1): Availability Policy, Catalog & Admin Config (Người 2)

> Quay về [Tổng quan phân chia công việc](./README.md).

## 1. Vai trò & Phạm vi sở hữu

Bạn phụ trách toàn bộ **dữ liệu cấu hình quán, danh mục dịch vụ, tài khoản thợ và Deep Module `BarberAvailability Policy`** ([02-design.md](../02-design.md#L48-L49)) gồm **19 endpoints**.

**Thư mục sở hữu**:
- `server/src/modules/shop/` (cấu hình quán `shop_config` & ngày nghỉ lễ `shop_holidays`)
- `server/src/modules/catalog/` (gói dịch vụ `services` & danh sách thợ công khai)
- `server/src/modules/barber-schedule/` (`barber_weekly_schedules`, `barber_time_offs` và `BarberAvailabilityPolicy`)
- `server/src/modules/admin-staff/` (quản lý tài khoản thợ `users` với `role = 'BARBER'`)

**Phụ thuộc đầu vào**:
- Từ **Người 1**: `@barbershop/shared`, `pool` / `withTransaction` / `lockBarbersForUpdate`, middlewares (`validate`, `requireAuth`, `requireRole`), `AppError`.
- Từ **BE-2**: interface `BookingConflictQueries` (từ `server/src/modules/contracts.ts`) để kiểm tra xung đột lịch hẹn hoạt động (`BR-06`). Trong lúc BE-2 chưa merge, có thể viết theo đúng chữ ký interface và nối thật khi ghép nhánh.

---

## 2. Danh sách 19 Endpoints cần triển khai

### 2.1. Nhóm Công khai Read-Only (`3 endpoints`)
| Method | Endpoint | Quyền | Yêu cầu triển khai |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/shop/info` | Public | Trả cấu hình `shop_config` (`openTime`, `closeTime`, `workDays`, `cancelCutoffMinutes`, `minAdvanceBookingMinutes`, `maxAdvanceBookingDays`) và danh sách `shop_holidays` sắp tới (`closed_date >= CURDATE()`, sắp tăng dần). |
| `GET` | `/api/v1/services` | Public | Trả danh sách `services` có `is_active = true`. |
| `GET` | `/api/v1/barbers` | Public | Trả danh sách `users` có `role = 'BARBER'` và `is_active = true` (tuyệt đối không trả `password_hash`). |

### 2.2. Nhóm Nghiệp vụ Lịch làm & Nghỉ của Thợ (`5 endpoints` — `requireRole('BARBER')`)
*Mọi truy vấn bắt buộc giới hạn theo `barber_id = req.user.id`.*

| Method | Endpoint | Yêu cầu triển khai & Bất biến |
| :--- | :--- | :--- |
| `GET` | `/api/v1/barber/weekly-schedule` | Trả đầy đủ 7 ngày `MON`..`SUN` của thợ hiện tại (nếu thợ mới chưa thiết lập ngày nào, trả trạng thái rõ ràng theo hợp đồng `@barbershop/shared`). |
| `PUT` | `/api/v1/barber/weekly-schedule` | 1. Kiểm tra đủ 7 thứ không trùng lặp.<br>2. Đọc `shop_config`: mọi thứ `isWorking = true` phải có `endTime > startTime` và nằm trọn trong `[shop.open_time, shop.close_time]`; vi phạm trả **`422 SCHEDULE_OUTSIDE_SHOP_HOURS`**.<br>3. Mở transaction + gọi `lockBarbersForUpdate(conn, [barberId])`.<br>4. Gọi `BookingConflictQueries.findFutureActiveBookingsOutsideWeeklySchedule(...)`: nếu có lịch tương lai `CONFIRMED`/`IN_PROGRESS` rơi ra ngoài lịch mới → rollback và trả **`409 WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS`** (kèm danh sách lịch bị ảnh hưởng trong `details`).<br>5. Upsert 7 dòng `barber_weekly_schedules` và commit (`FR-12`, `BR-06`). |
| `GET` | `/api/v1/barber/time-offs` | Lọc theo query `?from=&to=` (theo khoảng giao cắt ngày), sắp tăng dần theo `start_time`. |
| `POST` | `/api/v1/barber/time-offs` | 1. Chuẩn hóa về khoảng nửa mở `[start_time, end_time)`: nếu `isFullDay = true` chuyển `(startDate, endDate)` thành `[startDate 00:00:00, (endDate + 1 ngày) 00:00:00)`; nếu `isFullDay = false` ghép `(date, startTime, endTime)`.<br>2. Kiểm tra `end_time > start_time`.<br>3. Mở transaction + `lockBarbersForUpdate(conn, [barberId])`.<br>4. Kiểm tra chồng lấn lịch nghỉ đã có của cùng thợ → trùng trả **`409 TIME_OFF_OVERLAP`**.<br>5. Gọi `BookingConflictQueries.findActiveBookingsOverlappingRange(...)`: nếu có lịch `CONFIRMED`/`IN_PROGRESS` giao cắt → rollback và trả **`409 TIME_OFF_HAS_ACTIVE_BOOKINGS`** (kèm danh sách lịch vướng trong `details`).<br>6. Insert `barber_time_offs` và trả `201 Created` (`FR-13`, `BR-06`). |
| `DELETE` | `/api/v1/barber/time-offs/:id` | Chỉ xóa lịch nghỉ thuộc `barber_id = req.user.id`; không tồn tại hoặc không thuộc sở hữu trả `404 NOT_FOUND` / `403 FORBIDDEN`. Thành công trả `204 No Content`. |

### 2.3. Nhóm Quản trị Admin (`11 endpoints` — `requireRole('ADMIN')`)
| Method | Endpoint | Yêu cầu triển khai & Bất biến |
| :--- | :--- | :--- |
| `GET` | `/api/v1/admin/shop-config` | Đọc dòng `id = 1` trong `shop_config`. |
| `PUT` | `/api/v1/admin/shop-config` | Validate `closeTime > openTime`, `workDays` không rỗng, `maxAdvanceBookingDays > 0`; cập nhật `shop_config` (`FR-16`). |
| `GET` | `/api/v1/admin/holidays` | Lấy danh sách `shop_holidays`, hỗ trợ lọc `?from=&to=`. |
| `POST` | `/api/v1/admin/holidays` | Trong transaction: kiểm tra chưa tồn tại ngày nghỉ đó; gọi `BookingConflictQueries.findActiveBookingsInDate(conn, closedDate)` — nếu còn lịch `CONFIRMED`/`IN_PROGRESS` → chặn **`409 HOLIDAY_HAS_ACTIVE_BOOKINGS`** (`FR-17`, `BR-06`); hợp lệ thì insert và trả `201`. |
| `DELETE` | `/api/v1/admin/holidays/:closedDate` | Xóa theo `YYYY-MM-DD`; không tồn tại trả `404 NOT_FOUND`; thành công trả `204`. |
| `GET` | `/api/v1/admin/services` | Trả toàn bộ gói dịch vụ (cả `is_active = true` và `false`). |
| `POST` | `/api/v1/admin/services` | Tạo gói dịch vụ mới (`durationMinutes > 0 && durationMinutes % 15 === 0`, `price >= 0`), trả `201` (`FR-18`). |
| `PATCH` | `/api/v1/admin/services/:id` | Sửa `name`, `description`, `price`, `durationMinutes`, `isActive`; không động vào bản ghi `bookings` đã chụp snapshot (`BR-05`). Không tìm thấy trả `404 NOT_FOUND`. |
| `GET` | `/api/v1/admin/barbers` | Trả toàn bộ tài khoản `role = 'BARBER'` (cả active và inactive), không lộ `password_hash`. |
| `POST` | `/api/v1/admin/barbers` | Tạo tài khoản `role = 'BARBER'` với mật khẩu băm bằng cùng helper hash của Người 1; trùng SĐT trả **`409 PHONE_ALREADY_EXISTS`** (`FR-19`, `BR-01`). |
| `PATCH` | `/api/v1/admin/barbers/:id` | Cập nhật `name` và/hoặc `isActive`. Nếu `isActive` chuyển sang `false`: mở transaction + `lockBarbersForUpdate(conn, [id])` + gọi `BookingConflictQueries.findActiveBookingsForBarber(conn, id)` — nếu còn lịch `CONFIRMED`/`IN_PROGRESS` → chặn **`409 BARBER_HAS_ACTIVE_BOOKINGS`** (`BR-06`). Nếu tắt thành công, cân nhắc thu hồi session đang mở của thợ hoặc để `requireAuth` chặn ngay theo `is_active = false`. |

---

## 3. Hợp đồng nội bộ phải cung cấp cho BE-2 (`BarberAvailabilityPolicy`)

Triển khai theo đúng interface đã chốt ở `server/src/modules/contracts.ts`:

1. **`getEffectiveWorkingWindows(conn, barberId, date)`**:
   - Đọc `shop_config`, kiểm tra `date` thuộc `work_days` và không nằm trong `shop_holidays`. Nếu đóng cửa, trả `{ isShopOpen: false, closedReason, holidayReason, shopConfig, windows: [] }`.
   - Đọc `barber_weekly_schedules` theo `day_of_week` của `date`. Nếu không có hoặc `is_working = false`, trả `windows: []`.
   - Tính giao `(lịch cố định thứ đó ∩ [shop.open_time, shop.close_time])` rồi **trừ đi** mọi khoảng `barber_time_offs` của thợ giao cắt ngày `date`.
   - Trả về danh sách các khoảng thời gian hiệu lực `windows: Array<{ start: DateTime, end: DateTime }>` đã chuẩn hóa và sắp xếp tăng dần.
2. **`assertIntervalWithinWorkingHours(conn, barberId, startTime, endTime)`**:
   - Dùng trực tiếp trong transaction đặt/đổi lịch của BE-2: xác nhận `[startTime, endTime)` nằm trọn trong một khoảng thuộc `windows` của `getEffectiveWorkingWindows` (và ngày đó quán mở cửa). Nếu không thỏa, ném `AppError(422, 'SLOT_UNAVAILABLE', ...)` kèm nguyên nhân cụ thể.

---

## 4. Lưu ý kỹ thuật & Tiêu chí hoàn thành (DoD)

- Mọi câu SQL dùng tham số hóa (`?`) qua `mysql2/promise`, tuyệt đối không nối chuỗi input vào SQL.
- Luôn giữ quy tắc **khóa `lockBarbersForUpdate` trước khi kiểm tra active bookings** trong các thao tác `PUT /barber/weekly-schedule`, `POST /barber/time-offs`, `PATCH /admin/barbers/:id` để tránh race condition với request đặt lịch song song từ BE-2.
- Mọi thao tác thêm ngày nghỉ (`POST /admin/holidays`) cần cẩn trọng với giao dịch đặt lịch cùng ngày (kiểm tra trong transaction và chạy đúng với test `TC-26`).
- **Truy vết kiểm thử phải vượt qua**: `TC-17`, `TC-18`, `TC-19`, `TC-20`, `TC-24`, `TC-25`, `TC-26` ([05-testing.md](../05-testing.md#L50-L70)).
