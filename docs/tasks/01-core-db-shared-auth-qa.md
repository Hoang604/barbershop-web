# Đầu việc 1 — Core, DB, `@barbershop/shared`, Auth & QA Lead (Người 1)

> Quay về [Tổng quan phân chia công việc](./README.md).

## 1. Vai trò & Phạm vi sở hữu

Bạn đóng vai trò **Platform / Core & QA Lead**:
- Mở khóa toàn bộ 4 thành viên ở **Giai đoạn 0** bằng cách chốt nền tảng DB, toàn bộ hợp đồng `@barbershop/shared`, khung Express + Auth/RBAC và chữ ký interface nội bộ giữa BE-1 và BE-2.
- Ở **Giai đoạn 1–2**, giữ vai trò kiểm soát hợp đồng `shared/`, duyệt các thay đổi đụng lõi, và xây dựng bộ **Integration + Concurrency Test** bám sát [05-testing.md](../05-testing.md).

**Thư mục & file sở hữu**:
- Root & workspace wiring: `package.json`, `server/package.json`, `client/package.json` (chỉ phần dependency `@barbershop/shared` và scripts nền).
- Shared: `shared/src/**`.
- Database: `server/db/migrations/**`, `server/src/db/**`.
- Server Core & Auth: `server/src/config.ts`, `server/src/app.ts`, `server/src/server.ts`, `server/src/errors/**`, `server/src/middleware/**`, `server/src/modules/contracts.ts`, `server/src/modules/auth/**`.
- Kiểm thử: `server/tests/**` (và cập nhật trạng thái kiểm thử tại [05-testing.md](../05-testing.md)).

---

## 2. Giai đoạn 0 — Foundation Gate (Hoàn thành trước để mở khóa team)

### 2.1. Sửa các điểm nền tảng đang thiếu trong repo
- [ ] Khai báo `"@barbershop/shared": "*"` vào `dependencies` của [server/package.json](../../server/package.json) và [client/package.json](../../client/package.json), chạy `npm install` để cập nhật workspace link.
- [ ] Sửa script `dev` ở [package.json](../../package.json#L15): đổi `-n server,client` thành `-n shared,server,client` cho khớp đủ 3 tiến trình.
- [ ] Sửa [server/src/config.ts](../../server/src/config.ts#L47): sửa thông báo lỗi `MYSQL_PORT` đang ghi nhầm là `PORT`, bổ sung cấu hình phiên đăng nhập nếu cần (`SESSION_TTL_HOURS`, `COOKIE_SECURE`, `TZ` / timezone quán).
- [ ] Tách [server/src/server.ts](../../server/src/server.ts) thành:
  - `server/src/app.ts`: export hàm `createApp()` (để test tích hợp gọi được không cần mở port thật).
  - `server/src/server.ts`: gọi `createApp().listen(config.port, ...)` (bỏ hardcode port `3000`).
  - Bật `cors({ origin: config.clientOrigin, credentials: true })` để trình duyệt gửi được `HttpOnly` cookie.

### 2.2. Hoàn thiện tầng Database (`server/db/` & `server/src/db/`)
*(Lược đồ 7 bảng ở [001_initial_schema.sql](../../server/db/migrations/001_initial_schema.sql) và trình chạy [migrate.ts](../../server/src/db/migrate.ts) đã có sẵn).*

- [ ] Thêm migration `server/db/migrations/002_sessions.sql` theo gợi ý ở [03-database.md](../03-database.md#L276):
  - Bảng `sessions`: `id BIGINT UNSIGNED PK`, `token_hash CHAR(64) UNIQUE NOT NULL`, `user_id BIGINT UNSIGNED NOT NULL FK -> users(id) ON DELETE CASCADE`, `expires_at DATETIME NOT NULL`, `revoked_at DATETIME NULL`, `created_at TIMESTAMP`.
  - Chỉ mục `idx_sessions_user_id (user_id)` và `idx_sessions_expires_at (expires_at)`.
- [ ] Viết `server/src/db/pool.ts`:
  - Tạo `mysql2/promise` connection pool cấu hình `timezone: '+07:00'`, `dateStrings` / chuyển đổi kiểu rõ ràng và thống nhất.
  - Export `withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T>` (tự `beginTransaction`, `commit`, `rollback` và `release` trong `finally`).
  - Export `lockBarbersForUpdate(conn: PoolConnection, barberIds: number[]): Promise<LockedBarber[]>` — loại trùng và **sắp xếp `barberIds` theo thứ tự tăng dần** trước khi chạy `SELECT id, is_active FROM users WHERE id IN (...) AND role = 'BARBER' ORDER BY id ASC FOR UPDATE` để chống deadlock khi đổi lịch sang thợ khác ([03-database.md](../03-database.md#L274)).
- [ ] Viết `server/src/db/seed.ts` (kèm script `npm run db:seed` ở root và `server/package.json`):
  - Idempotent (chạy lại nhiều lần không lỗi): chèn `shop_config` dòng `id = 1` (vd: `08:30`–`20:30`, `MON..SUN`, cutoff `120p`, min advance `30p`, max `30` ngày), 1 tài khoản `ADMIN` mặc định, 2–3 tài khoản `BARBER` có sẵn `barber_weekly_schedules` mặc định và 3–4 gói `services` mẫu (30p, 45p, 60p).

### 2.3. Viết toàn bộ `@barbershop/shared` (`shared/src/`)
Tổ chức theo module nhỏ và re-export tại `shared/src/index.ts`:

- [ ] `constants.ts`:
  - `SLOT_STEP_MINUTES = 15`
  - `SHOP_TIMEZONE_OFFSET = '+07:00'`
  - `GUEST_BOOKINGS_STORAGE_KEY = 'barbershop_guest_bookings_v1'`
  - `USER_ROLES` (`ADMIN`, `BARBER`, `CUSTOMER`)
  - `BOOKING_STATUSES` (`CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `NO_SHOW`, `CANCELLED`) và `ACTIVE_BOOKING_STATUSES` (`CONFIRMED`, `IN_PROGRESS`)
  - `DAYS_OF_WEEK` (`MON`..`SUN`)
  - `SLOT_STATUSES` (`AVAILABLE`, `UNAVAILABLE`) và `SLOT_UNAVAILABLE_REASONS` (`SHOP_CLOSED`, `HOLIDAY`, `OUTSIDE_SCHEDULE`, `TIME_OFF`, `BOOKED`, `TOO_SOON`, `OUT_OF_RANGE`)
  - `ERROR_CODES`: đầy đủ **20 mã lỗi nghiệp vụ** ở [04-api.md](../04-api.md#L138-L161).
- [ ] `primitives.ts`:
  - Zod validators dùng chung: `positiveIntIdSchema`, `phoneNumberSchema`, `dateStringSchema` (`YYYY-MM-DD`), `timeStringSchema` (`HH:mm`), `isoDateTimeSchema` (ISO-8601 có offset), `durationMinutesSchema` (số nguyên dương chia hết cho 15).
- [ ] `api-envelope.ts`:
  - Kiểu và schema cho `{ data: T }` và `{ error: { code: ErrorCode, message: string, details?: ValidationIssue[] } }`.
- [ ] Schemas & inferred Types cho đủ **5 nhóm endpoints** ở [04-api.md](../04-api.md#L40-L135):
  - `auth.ts`: `registerSchema`, `loginSchema`, `authUserSchema`.
  - `shop.ts`: `shopConfigSchema`, `updateShopConfigSchema`, `shopHolidaySchema`, `createHolidaySchema`, `publicShopInfoSchema`.
  - `catalog.ts`: `serviceSchema`, `createServiceSchema`, `updateServiceSchema`, `publicBarberSchema`, `adminBarberSchema`, `createBarberSchema`, `updateBarberSchema`.
  - `schedule.ts`: `weeklyScheduleDaySchema`, `putWeeklyScheduleSchema`, `createTimeOffSchema` (discriminated union theo `isFullDay: true | false`), `timeOffSchema`, `listTimeOffsQuerySchema`.
  - `booking.ts`: `availabilityQuerySchema`, `availabilityResponseSchema`, `createBookingSchema`, `guestLookupSchema`, `guestRescheduleSchema`, `guestCancelSchema`, `customerRescheduleSchema`, `linkGuestBookingSchema`, `listCustomerBookingsQuerySchema`, `listBarberBookingsQuerySchema`, `barberUpdateBookingStatusSchema` (chỉ cho phép `IN_PROGRESS | COMPLETED | NO_SHOW`), `listAdminBookingsQuerySchema`, `adminUpdateBookingStatusSchema`, `bookingResponseSchema`, `guestBookingStorageItemSchema`.

### 2.4. Server Core Middlewares & Module Auth (`5 endpoints`)
- [ ] `server/src/errors/app-error.ts`: lớp `AppError(statusCode, code, message, details?)` và `errorHandler` middleware chuẩn hóa mọi lỗi về `{ error: { code, message, details } }` (map `ZodError` → `400 VALIDATION_ERROR`, không rò rỉ stack trace hay thông tin DB ra ngoài).
- [ ] `server/src/middleware/validate.ts`: middleware validate `body`, `query`, `params` bằng schema Zod từ `@barbershop/shared`.
- [ ] `server/src/middleware/auth.ts`:
  - Parse cookie phiên (dùng header `Cookie` chuẩn hoặc `cookie-parser`), băm token bằng SHA-256 so với `sessions.token_hash`, kiểm tra chưa bị `revoked_at`, chưa quá `expires_at`, và user có `is_active = true`.
  - `optionalAuth`: gắn `req.user` nếu có phiên hợp lệ, không chặn request khi là Guest (dùng cho `POST /api/v1/bookings`).
  - `requireAuth`: trả `401 UNAUTHORIZED` nếu chưa đăng nhập hoặc phiên hết hạn / tài khoản bị khóa.
  - `requireRole(...roles)`: trả `403 FORBIDDEN` nếu `req.user.role` không khớp.
- [ ] Triển khai **5 endpoints**:
  - `GET /api/v1/health` → `200 { data: { status: "ok" } }` (kiểm tra kết nối DB sẵn sàng).
  - `POST /api/v1/auth/register`: validate `{ name, phoneNumber, password }`, **không chấp nhận `role` từ client**, luôn chèn `role = 'CUSTOMER'` (`BR-01`), băm mật khẩu bằng `crypto.scrypt` + salt ngẫu nhiên (`NFR-04`), trùng SĐT trả `409 PHONE_ALREADY_EXISTS`, tạo session + set `HttpOnly` cookie, trả `201`.
  - `POST /api/v1/auth/login`: xác thực SĐT + mật khẩu bằng `crypto.timingSafeEqual`, chặn tài khoản `is_active = false`, tạo session + set `HttpOnly` cookie, trả `200`.
  - `POST /api/v1/auth/logout` (Authenticated): cập nhật `revoked_at = NOW()`, xóa cookie, trả `204`.
  - `GET /api/v1/auth/me` (Authenticated): trả `200 { data: { user } }`.
- [ ] Khai báo sẵn chữ ký 2 interface nội bộ trong `server/src/modules/contracts.ts`:
  - `BarberAvailabilityPolicy` (do BE-1 triển khai, BE-2 sử dụng).
  - `BookingConflictQueries` (do BE-2 triển khai, BE-1 sử dụng).
  - Khung mount router trong `server/src/app.ts` có chỗ cắm sẵn cho `be-1` và `be-2`.

---

## 3. Giai đoạn 1 & 2 — Review Hợp đồng & QA Harness

- [ ] Kiểm soát chất lượng chung: chạy và giữ xanh `npm run typecheck && npm run build` sau mỗi đợt merge.
- [ ] Xây dựng bộ test tự động (dùng `node:test` có sẵn trên Node 22 hoặc thống nhất test runner với team) phủ [05-testing.md](../05-testing.md):
  - **Unit Tests**: Zod schema validation, thuật toán sinh lưới 15 phút (`BR-03`), quy tắc chuyển trạng thái (`BR-07`), tính cutoff.
  - **Integration Tests (Express + MySQL Docker)**: viết helper reset DB sạch giữa các test, phủ toàn bộ `TC-01`..`TC-28` (đặc biệt `TC-14` register truyền `role: "ADMIN"`, `TC-28` RBAC Admin, `TC-12/13` đổi lịch nguyên tử, `TC-19/20/25/26` chặn orphan booking `BR-06`).
  - **Concurrency Test (`TC-05`)**: bắn đồng thời nhiều request `POST /api/v1/bookings` bằng `Promise.all` vào cùng `(barberId, startTime)` để chứng minh đúng 1 request `201` và các request còn lại `409 BOOKING_CONFLICT` (`NFR-01`, `BR-04`).
- [ ] Cập nhật kết quả thực tế vào bảng Test Cases ở [05-testing.md](../05-testing.md#L20-L70).

---

## 4. Tiêu chí hoàn thành (Definition of Done)

- `npm run db:up && npm run db:migrate && npm run db:seed` chạy thành công từ DB trống.
- `npm run typecheck && npm run build` xanh trên cả 3 workspace `shared`, `server`, `client`.
- 5 endpoints `health` + `auth/*` chạy đúng đặc tả, qua `TC-14` và `TC-28`.
- Bộ test tự động chạy xanh toàn bộ 28 kịch bản `TC-01`..`TC-28` sau khi ghép BE-1 và BE-2.
