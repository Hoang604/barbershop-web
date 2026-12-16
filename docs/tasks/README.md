# Kế hoạch Phân chia Công việc (5 thành viên — Barbershop Web)

Thư mục này phân rã toàn bộ phạm vi v1 của **Barbershop Web** thành **5 đầu việc độc lập** theo mô hình **1 Core/Platform & QA – 2 Backend – 2 Frontend**, bám sát bộ tài liệu đặc tả gốc:

- [01. Đặc tả Yêu cầu Phần mềm (SRS)](../01-srs.md)
- [02. Phân tích & Thiết kế Hệ thống](../02-design.md)
- [03. Thiết kế Cơ sở Dữ liệu](../03-database.md)
- [04. Đặc tả REST API](../04-api.md)
- [05. Kế hoạch & Kịch bản Kiểm thử](../05-testing.md)

---

## 1. Bảng phân công tổng quan (5 thành viên)

| # | Vai trò | Tài liệu nhiệm vụ | Phạm vi sở hữu chính | Đầu ra định lượng |
| :--- | :--- | :--- | :--- | :--- |
| **1** | **Core, DB, Shared, Auth & QA Lead** | [01-core-db-shared-auth-qa.md](./01-core-db-shared-auth-qa.md) | `shared/**`, `server/db/**`, `server/src/db/**`, `server/src/{app,server,config}.ts`, `server/src/{middleware,errors}/**`, `server/src/modules/auth/**`, `server/tests/**` | DB pool/tx/lock, `002_sessions.sql`, `seed`, toàn bộ `@barbershop/shared`, Express core + **5 endpoints** (`health` + `auth/*`), bộ test `TC-01`..`TC-28` |
| **2** | **Backend 1 (BE-1): Availability Policy, Catalog & Admin Config** | [02-backend-availability-catalog.md](./02-backend-availability-catalog.md) | `server/src/modules/{shop,catalog,barber-schedule,admin-staff}/**` | **19 endpoints** (Public read-only, Barber weekly schedule & time-offs, Admin config/holidays/services/barbers) + Deep Module `BarberAvailabilityPolicy` |
| **3** | **Backend 2 (BE-2): Slot Engine & Booking Lifecycle** | [03-backend-booking-lifecycle.md](./03-backend-booking-lifecycle.md) | `server/src/modules/bookings/**` | **14 endpoints** (`GET /availability`, Guest/Customer đặt/tra cứu/đổi/hủy/liên kết, Barber & Admin quản lý lịch) + `BookingConflictQueries` |
| **4** | **Frontend 1 (FE-1): FE Foundation & Cụm Khách hàng** | [04-frontend-customer-app.md](./04-frontend-customer-app.md) | `client/index.html`, `client/src/{main,App,router}.tsx`, `client/src/{lib,auth,components}/**`, `client/src/features/{auth,public,booking,customer}/**` | App shell, Router, `AuthContext`, `apiClient`, UI primitives + **6 nhóm màn hình** (`/`, `/services`, `/book`, `/my-bookings`, `/my-bookings/link`, `/login` & `/register`) |
| **5** | **Frontend 2 (FE-2): Cổng Nội bộ (Barber & Admin)** | [05-frontend-staff-portals.md](./05-frontend-staff-portals.md) | `client/src/features/{barber,admin}/**` | **6 màn hình** (`/barber/bookings`, `/barber/schedule`, `/admin/bookings`, `/admin/services`, `/admin/barbers`, `/admin/config`) |

> **Tổng cộng**: `5 + 19 + 14 = 38 endpoints` (khớp toàn bộ [04-api.md](../04-api.md#L38-L135)) và toàn bộ **11 nhóm màn hình** (khớp Sitemap ở [02-design.md](../02-design.md#L293-L330)).

---

## 2. Quy ước kỹ thuật thống nhất toàn team

Mọi thành viên tuân thủ các quy ước sau để tránh xung đột khi ghép nhánh:

1. **Cơ chế xác thực (Auth)**:
   - Dùng **server-side session** (`002_sessions.sql`) lưu `token_hash` trong MySQL + cookie `HttpOnly`, `SameSite=Lax`.
   - `server/` bật `cors({ origin: config.clientOrigin, credentials: true })`; `client/` luôn gửi `credentials: 'include'`.
   - Mọi request xác thực đều kiểm tra lại `users.is_active = true` và `users.role` ở server (`NFR-04`).
2. **Hợp đồng dữ liệu (`@barbershop/shared`)**:
   - Không tự định nghĩa lại DTO, enum hay mã lỗi trong `server/` hoặc `client/` — import trực tiếp từ `@barbershop/shared`.
   - Mọi chỉnh sửa schema hoặc mã lỗi trong `shared/` phải thông qua **Người 1** để giữ đồng bộ cho cả 4 nhánh còn lại.
3. **Ngày giờ & Khoảng thời gian**:
   - Múi giờ quán cố định `+07:00` (MySQL pool cấu hình `timezone: '+07:00'`).
   - API truyền `YYYY-MM-DD` cho ngày, `HH:mm` cho giờ trong ngày và ISO-8601 có offset `+07:00` cho `startTime`/`endTime` ([04-api.md](../04-api.md#L11-L14)).
   - Mọi khoảng thời gian nghỉ và lịch hẹn dùng quy ước **nửa mở `[start_time, end_time)`** ([03-database.md](../03-database.md#L272)); giao cắt được kiểm tra thống nhất bằng `a.start_time < b.end_time AND a.end_time > b.start_time`.
   - Bước lưới khung giờ cố định là **15 phút** (`SLOT_STEP_MINUTES = 15`).
4. **Cấu trúc phản hồi HTTP**:
   - Thành công: `{ "data": ... }` (trừ `204 No Content`).
   - Lỗi: `{ "error": { "code": "...", "message": "...", "details": [...] } }` với đúng 20 mã lỗi ở [04-api.md](../04-api.md#L138-L161).
5. **Quy tắc sở hữu file (Tránh merge conflict)**:
   - Mỗi người chỉ sửa file trong thư mục được giao ở bảng mục 1.
   - Các điểm ghép nối duy nhất giữa 2 nhánh cùng tầng là các file hợp đồng nội bộ nêu ở mục 4 bên dưới.

---

## 3. Danh mục bắt buộc import từ `@barbershop/shared` (Không tự chế lại)

Gói `@barbershop/shared` ([shared/src/index.ts](../../shared/src/index.ts)) đã được cài sẵn làm dependency cho cả `server/` và `client/`, thuần ESM + `zod` (không phụ thuộc Node hay DOM). **Tất cả BE-1, BE-2, FE-1, FE-2 bắt buộc import trực tiếp từ `@barbershop/shared`**, tuyệt đối không tự định nghĩa lại enum, regex, DTO type, mã lỗi hay hàm nghiệp vụ dưới đây:

| Nhóm / File nguồn | Biểu tượng (Exports) bắt buộc import | Ai dùng & dùng vào việc gì |
| :--- | :--- | :--- |
| **Hằng số & Enums**<br>[constants.ts](../../shared/src/constants.ts) | `SLOT_STEP_MINUTES` (`15`), `SHOP_TIMEZONE_OFFSET` (`+07:00`), `GUEST_BOOKINGS_STORAGE_KEY` (`barbershop_guest_bookings_v1`), `USER_ROLES` / `UserRole`, `BOOKING_STATUSES` / `BookingStatus`, `ACTIVE_BOOKING_STATUSES` / `ActiveBookingStatus`, `BARBER_TARGET_BOOKING_STATUSES` / `BarberTargetBookingStatus`, `DAYS_OF_WEEK` / `DayOfWeek`, `SLOT_STATUSES` / `SlotStatus`, `SLOT_UNAVAILABLE_REASONS` / `SlotUnavailableReason`, `ERROR_CODES` / `ErrorCode` | **Tất cả (BE-1, BE-2, FE-1, FE-2)**: không hardcode chuỗi role, status, thứ, lý do slot bận, key `localStorage` hay chuỗi mã lỗi. |
| **Validators nguyên thủy & Envelope**<br>[primitives.ts](../../shared/src/primitives.ts), [envelope.ts](../../shared/src/envelope.ts) | `positiveIntIdSchema`, `positiveIntIdParamSchema`, `idParamSchema` / `IdParam`, `phoneNumberSchema`, `dateStringSchema`, `timeStringSchema`, `isoDateTimeSchema`, `durationMinutesSchema`, `nonNegativePriceSchema`, `errorCodeSchema`, `validationIssueSchema` / `ValidationIssue`, `apiErrorResponseSchema`, `createApiSuccessResponseSchema`, `ApiErrorBody`, `ApiErrorResponse`, `ApiSuccessResponse<T>` | **BE-1, BE-2**: dùng `idParamSchema` và các schema nguyên thủy trong `validate(...)`.<br>**FE-1, FE-2**: dùng `ApiSuccessResponse` / `ApiErrorResponse` trong `apiClient` và validate input form. |
| **Pure Logic Thời gian**<br>[time-rules.ts](../../shared/src/time-rules.ts) | `timeToMinutes`, `minutesToTime`, `isAlignedToSlotStep`, `getDayOfWeek`, `isTimeRangeWithinShopHours`, `intervalsOverlap` | **BE-1**: check giờ cố định trong giờ quán (`422`), check trùng `time_offs` (`409`).<br>**BE-2**: sinh lưới 15 phút, kiểm tra giao cắt nửa mở `[start, end)` cho slot/overlap.<br>**FE-1, FE-2**: validate giờ trên form `/barber/schedule`, `/admin/config`, suy thứ từ `YYYY-MM-DD`. |
| **Pure Logic Trạng thái & Cutoff**<br>[booking-rules.ts](../../shared/src/booking-rules.ts) | `isActiveBookingStatus`, `evaluateBookingStatusTransition` (`TransitionEvaluation`), `getAllowedNextStatuses`, `canCustomerModifyBooking` | **BE-1**: lọc lịch active cho `BR-06`.<br>**BE-2**: enforce `BR-07` (`403`/`409`) và tính `canCancel` / `canReschedule` / `CANCEL_CUTOFF_EXCEEDED`.<br>**FE-1**: bật/tắt nút Hủy/Đổi theo cutoff.<br>**FE-2**: chỉ hiển thị đúng các nút chuyển trạng thái hợp lệ cho Barber/Admin. |
| **Auth DTO & Schemas**<br>[auth.ts](../../shared/src/auth.ts) | `userRoleSchema`, `passwordSchema`, `registerBodySchema` / `RegisterBody`, `loginBodySchema` / `LoginBody`, `authUserSchema` / `AuthUser`, `authResponseDataSchema` / `AuthResponseData` | **FE-1**: form `/login`, `/register` và kiểu user trong `AuthContext`.<br>**BE-1**: tái dùng `passwordSchema` khi tạo tài khoản thợ. |
| **Shop & Holidays DTO**<br>[shop.ts](../../shared/src/shop.ts) | `dayOfWeekSchema`, `shopConfigSchema` / `ShopConfig`, `updateShopConfigBodySchema` / `UpdateShopConfigBody`, `shopHolidaySchema` / `ShopHoliday`, `createHolidayBodySchema` / `CreateHolidayBody`, `holidayDateParamSchema` / `HolidayDateParam`, `listHolidaysQuerySchema` / `ListHolidaysQuery`, `publicShopInfoSchema` / `PublicShopInfo` | **BE-1**: validate và trả response cho `/shop/info`, `/admin/shop-config`, `/admin/holidays`.<br>**FE-1**: trang `/`.<br>**FE-2**: trang `/admin/config`, `/barber/schedule`. |
| **Services & Barbers DTO**<br>[catalog.ts](../../shared/src/catalog.ts) | `serviceSchema` / `Service`, `createServiceBodySchema` / `CreateServiceBody`, `updateServiceBodySchema` / `UpdateServiceBody`, `publicBarberSchema` / `PublicBarber`, `adminBarberSchema` / `AdminBarber`, `createBarberBodySchema` / `CreateBarberBody`, `updateBarberBodySchema` / `UpdateBarberBody` | **BE-1**: `/services`, `/barbers`, `/admin/services`, `/admin/barbers`.<br>**FE-1**: `/services`, `/book`.<br>**FE-2**: `/admin/services`, `/admin/barbers`, dropdown lọc `/admin/bookings`. |
| **Barber Schedule & Time-Off DTO**<br>[schedule.ts](../../shared/src/schedule.ts) | `weeklyScheduleDaySchema` / `WeeklyScheduleDay`, `putWeeklyScheduleBodySchema` / `PutWeeklyScheduleBody`, `createTimeOffBodySchema` / `CreateTimeOffBody`, `timeOffSchema` / `TimeOff`, `listTimeOffsQuerySchema` / `ListTimeOffsQuery` | **BE-1**: `/barber/weekly-schedule`, `/barber/time-offs`.<br>**FE-2**: trang `/barber/schedule`. |
| **Availability & Bookings DTO**<br>[booking.ts](../../shared/src/booking.ts) | `bookingStatusSchema`, `barberTargetBookingStatusSchema`, `slotStatusSchema`, `slotUnavailableReasonSchema`, `availabilityQuerySchema` / `AvailabilityQuery`, `availabilitySlotSchema` / `AvailabilitySlot`, `availabilityResponseSchema` / `AvailabilityResponse`, `bookingCodeSchema`, `createBookingBodySchema` / `CreateBookingBody`, `guestVerificationBodySchema` / `GuestVerificationBody`, `guestLookupBodySchema` / `GuestLookupBody`, `guestCancelBodySchema` / `GuestCancelBody`, `linkGuestBookingBodySchema` / `LinkGuestBookingBody`, `guestRescheduleBodySchema` / `GuestRescheduleBody`, `customerRescheduleBodySchema` / `CustomerRescheduleBody`, `listCustomerBookingsQuerySchema` / `ListCustomerBookingsQuery`, `listBarberBookingsQuerySchema` / `ListBarberBookingsQuery`, `barberUpdateBookingStatusBodySchema` / `BarberUpdateBookingStatusBody`, `listAdminBookingsQuerySchema` / `ListAdminBookingsQuery`, `adminUpdateBookingStatusBodySchema` / `AdminUpdateBookingStatusBody`, `bookingResponseSchema` / `BookingResponse`, `guestBookingStorageItemSchema` / `GuestBookingStorageItem` | **BE-2**: toàn bộ 14 endpoints `/availability`, `/bookings/*`, `/me/bookings/*`, `/barber/bookings/*`, `/admin/bookings/*`.<br>**FE-1**: `/book`, `/my-bookings`, `/my-bookings/link` và đọc/ghi `localStorage` bằng `guestBookingStorageItemSchema`.<br>**FE-2**: `/barber/bookings`, `/admin/bookings`. |

> **Quy tắc cập nhật**: Nếu BE hoặc FE cần thêm field/schema/hàm pure logic dùng chung mới, báo **Người 1** bổ sung vào `shared/src/` rồi chạy `npm run build --workspace=shared` — không viết bản sao cục bộ trong `server/` hoặc `client/`.

---

## 4. Hợp đồng nội bộ giữa các thành viên

```mermaid
flowchart LR
    P1["Người 1: Core, DB, Shared, Auth & QA"]
    BE1["Người 2 (BE-1): Availability & Catalog"]
    BE2["Người 3 (BE-2): Slot Engine & Bookings"]
    FE1["Người 4 (FE-1): FE Shell & Customer"]
    FE2["Người 5 (FE-2): Barber & Admin Portals"]

    P1 -->|"shared schemas, DB pool/lock, middlewares"| BE1
    P1 -->|"shared schemas, DB pool/lock, middlewares"| BE2
    P1 -->|"shared schemas, types, error codes"| FE1
    P1 -->|"shared schemas, types, error codes"| FE2

    BE1 -->|"BarberAvailabilityPolicy"| BE2
    BE2 -->|"BookingConflictQueries"| BE1

    FE1 -->|"apiClient, AuthContext, ProtectedRoute, UI primitives"| FE2
```

- **Từ Người 1 cung cấp sẵn ở `server/src/` (BE-1 & BE-2 bắt buộc dùng chung, không tự viết lại)**:
  - DB & khóa đồng thời ([pool.ts](../../server/src/db/pool.ts)): `pool`, `withTransaction`, `lockBarbersForUpdate`.
  - Lỗi & validate ([app-error.ts](../../server/src/errors/app-error.ts), [validate.ts](../../server/src/middleware/validate.ts)): `AppError`, `validate({ body, query, params })` (đọc `req.body`, `req.validatedQuery`, `req.validatedParams`).
  - Xác thực & phân quyền ([auth.ts](../../server/src/middleware/auth.ts), [password.ts](../../server/src/modules/auth/password.ts)): `optionalAuth`, `requireAuth`, `requireRole`, `hashPassword` (BE-1 dùng cho `POST /admin/barbers`).
  - Gắn router & test ([app.ts](../../server/src/app.ts), [contracts.ts](../../server/src/modules/contracts.ts), [test-env.ts](../../server/tests/helpers/test-env.ts)): `createApp({ mountExtraRoutes })`, `BarberAvailabilityPolicy`, `BookingConflictQueries`, `resetDatabase`, `startTestServer`.
- **Giữa BE-1 và BE-2**:
  - **BE-1 cung cấp** `BarberAvailabilityPolicy` (`getEffectiveWorkingWindows(conn, barberId, date)` và `assertIntervalWithinWorkingHours(conn, barberId, startTime, endTime)`) để BE-2 sinh lưới slot và kiểm tra điều kiện slot bên trong transaction đặt/đổi lịch.
  - **BE-2 cung cấp** `BookingConflictQueries` (các hàm kiểm tra lịch `CONFIRMED`/`IN_PROGRESS` giao cắt chạy trên `conn` đã khóa `FOR UPDATE`) để BE-1 thực thi `BR-06` khi sửa lịch cố định, tạo lịch nghỉ, thêm ngày nghỉ quán hoặc tắt thợ.
- **Giữa FE-1 và FE-2**:
  - **FE-1 cung cấp** khung `client/` (`router`, `apiClient`, `AuthContext`, `ProtectedRoute`, `AppLayout`, `BookingStatusBadge`, `ErrorBanner`, `Modal`, `format.ts`) ở Giai đoạn 0 để FE-2 phát triển song song toàn bộ màn hình Barber/Admin mà không trùng code nền.

---

## 5. Lộ trình 3 giai đoạn

1. **Giai đoạn 0 — Foundation Gate (Mở khóa team)**:
   - **Người 1** hoàn tất và merge vào nhánh chính: dọn lỗi nền trong repo, `002_sessions.sql`, `pool/withTransaction/lockBarbersForUpdate`, `seed`, toàn bộ `@barbershop/shared`, Express core + 5 endpoints Auth/Health, và file khai báo chữ ký 2 interface nội bộ cho BE-1/BE-2.
   - **FE-1** dựng khung `client/` (Vite entry, router, `AuthContext`, `apiClient`, UI primitives) và chốt quy ước styling với **FE-2**.
   - **BE-1, BE-2, FE-2** rà soát hợp đồng ở `@barbershop/shared` và `04-api.md` để chốt sớm mọi trường hợp biên.
2. **Giai đoạn 1 — Phát triển song song (4 nhánh độc lập)**:
   - `be-1`, `be-2`, `fe-1`, `fe-2` triển khai độc lập trong thư mục riêng. Trong lúc chờ endpoint thật, FE-1/FE-2 có thể mock response theo đúng kiểu export từ `@barbershop/shared`.
   - **Người 1** review các thay đổi ở `shared/`, giữ `npm run typecheck && npm run build` xanh, và xây dần bộ test tự động theo tiến độ merge của BE-1 và BE-2.
3. **Giai đoạn 2 — Tích hợp & Nghiệm thu**:
   - Nối đầy đủ FE ↔ BE, chạy toàn bộ 28 kịch bản kiểm thử ở [05-testing.md](../05-testing.md#L24-L70) (bao gồm Concurrency Test `TC-05`), cập nhật cột kết quả trong `docs/05-testing.md` và kiểm tra Responsive trên desktop/mobile.
