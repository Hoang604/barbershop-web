# 04. Đặc tả REST API (API Specification)

Tài liệu này định nghĩa hợp đồng giao tiếp HTTP/JSON giữa **Client (`client/`)** và **Server (`server/`)** của hệ thống **Barbershop Web**, thống nhất schema validate với `@barbershop/shared` (`zod`) và ánh xạ trực tiếp sang mô hình CSDL ở [03-database.md](./03-database.md).

---

## 1. Quy ước chung

- **Base URL**: `/api/v1` (môi trường local dev: `http://localhost:3000/api/v1`).
- **Định dạng dữ liệu**: `Content-Type: application/json; charset=utf-8` (giới hạn body hiện tại là `100kb` theo [server/src/server.ts](../server/src/server.ts#L15)).
- **Định dạng ngày giờ**:
  - Ngày (`date` / `closedDate`): `YYYY-MM-DD`.
  - Giờ trong ngày (`openTime` / `closeTime`): `HH:mm` (24h).
  - Thời điểm lịch hẹn & ca làm (`startTime` / `endTime`): ISO-8601 chuẩn múi giờ quán (ví dụ `2026-12-20T09:30:00+07:00`).
- **Xác thực & Phân quyền (Auth / RBAC)**:
  - Sử dụng phiên đăng nhập bảo mật qua `HttpOnly`, `SameSite=Lax` Cookie (hoặc `Authorization: Bearer <token>` tùy cấu hình triển khai); quyền (`ADMIN`, `BARBER`, `CUSTOMER`) và trạng thái `is_active` luôn được kiểm tra từ phía server.
  - Thao tác của **Guest** không yêu cầu đăng nhập nhưng bắt buộc truyền cặp `{ bookingCode, phoneNumber }` trong **JSON body** (dùng `POST`/`PATCH`, không truyền trên query string để tránh lộ mã và SĐT vào log URL).
- **Cấu trúc phản hồi thống nhất**:

```json
// Thành công (200 OK / 201 Created)
{
  "data": { }
}

// Lỗi (4xx / 5xx)
{
  "error": {
    "code": "BOOKING_CONFLICT",
    "message": "Khung giờ này vừa được đặt bởi khách hàng khác.",
    "details": []
  }
}
```

---

## 2. Danh mục Endpoints

### 2.1. Nhóm Công khai & Tra cứu khung giờ (Public)

| Method | Endpoint | Quyền | Mô tả |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | Public | Kiểm tra trạng thái sống của API server |
| `GET` | `/api/v1/shop/info` | Public | Lấy cấu hình hiển thị quán (`openTime`, `closeTime`, `workDays`, `cancelCutoffMinutes`, `minAdvanceBookingMinutes`, `maxAdvanceBookingDays`) và danh sách ngày nghỉ sắp tới |
| `GET` | `/api/v1/services` | Public | Lấy danh sách gói dịch vụ đang mở (`is_active = true`) |
| `GET` | `/api/v1/barbers` | Public | Lấy danh sách thợ đang hoạt động (`role = 'BARBER'`, `is_active = true`) |
| `GET` | `/api/v1/availability` | Public | Tính và trả về toàn bộ lưới khung giờ **Trống (`AVAILABLE`)** và **Bận (`UNAVAILABLE`)** |

**Chi tiết `GET /api/v1/availability`**:
- **Query params**: `serviceId` (số nguyên dương), `barberId` (số nguyên dương), `date` (`YYYY-MM-DD`).
- **Response (`200 OK`)**:
```json
{
  "data": {
    "date": "2026-12-20",
    "barberId": 2,
    "serviceId": 1,
    "durationMinutes": 45,
    "isShopOpen": true,
    "holidayReason": null,
    "slots": [
      { "startTime": "2026-12-20T08:00:00+07:00", "endTime": "2026-12-20T08:45:00+07:00", "status": "UNAVAILABLE", "reason": "OUTSIDE_SCHEDULE" },
      { "startTime": "2026-12-20T08:30:00+07:00", "endTime": "2026-12-20T09:15:00+07:00", "status": "AVAILABLE", "reason": null },
      { "startTime": "2026-12-20T09:00:00+07:00", "endTime": "2026-12-20T09:45:00+07:00", "status": "UNAVAILABLE", "reason": "BOOKED" }
    ]
  }
}
```

---

### 2.2. Nhóm Xác thực & Tài khoản (Auth)

| Method | Endpoint | Quyền | Request Body | Response chính |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/register` | Public | `{ name, phoneNumber, password }` *(chỉ tạo `CUSTOMER`)* | `201` `{ user }` + set auth cookie |
| `POST` | `/api/v1/auth/login` | Public | `{ phoneNumber, password }` | `200` `{ user }` + set auth cookie |
| `POST` | `/api/v1/auth/logout` | Authenticated | — | `204 No Content` + xóa cookie |
| `GET` | `/api/v1/auth/me` | Authenticated | — | `200` `{ user: { id, name, phoneNumber, role, isActive } }` |

---

### 2.3. Nhóm Đặt lịch & Quản lý lịch phía Khách (Guest & Customer)

| Method | Endpoint | Quyền | Request Body / Params | Mô tả & Hành vi chính |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/bookings` | Public / Customer | `{ serviceId, barberId, startTime, customerName, phoneNumber, note? }` | Đặt lịch xác nhận ngay (`CONFIRMED`), chụp snapshot gói, lưu ghi chú tùy chọn, sinh `bookingCode`. Nếu đã đăng nhập Customer tự gắn `customer_id`. Trả `201 Created`. |
| `POST` | `/api/v1/bookings/guest/lookup` | Guest | `{ bookingCode, phoneNumber }` | Xác thực kép Mã + SĐT, trả chi tiết lịch kèm cờ `canCancel`, `canReschedule` theo cutoff. |
| `PATCH` | `/api/v1/bookings/guest/reschedule` | Guest | `{ bookingCode, phoneNumber, barberId, startTime }` | Đổi lịch nguyên tử cho Guest trước cutoff. |
| `POST` | `/api/v1/bookings/guest/cancel` | Guest | `{ bookingCode, phoneNumber }` | Hủy lịch cho Guest trước cutoff (`CONFIRMED -> CANCELLED`), giải phóng slot ngay. |
| `GET` | `/api/v1/me/bookings` | `CUSTOMER` | Query: `?status=&from=&to=` | Lấy toàn bộ danh sách lịch hẹn gắn với `customer_id` hiện tại. |
| `POST` | `/api/v1/me/bookings/link-guest` | `CUSTOMER` | `{ bookingCode, phoneNumber }` | Liên kết lịch Guest (`customer_id IS NULL`) vào tài khoản Customer hiện tại. |
| `PATCH` | `/api/v1/me/bookings/:id/reschedule` | `CUSTOMER` | `{ barberId, startTime }` | Đổi lịch nguyên tử cho lịch thuộc sở hữu Customer trước cutoff. |
| `POST` | `/api/v1/me/bookings/:id/cancel` | `CUSTOMER` | — | Hủy lịch thuộc sở hữu Customer trước cutoff. |

---

### 2.4. Nhóm Nghiệp vụ Thợ cắt tóc (Barber Portal)

*Toàn bộ nhóm `/api/v1/barber/*` bắt buộc đã đăng nhập với `role = 'BARBER'` và `is_active = true`; mọi truy vấn tự động giới hạn theo `barber_id = current_user.id`.*

| Method | Endpoint | Request Body / Query | Mô tả & Quy tắc |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/barber/weekly-schedule` | — | Lấy lịch làm cố định 7 thứ (`MON`–`SUN`) hiện tại của thợ |
| `PUT` | `/api/v1/barber/weekly-schedule` | `{ days: Array<{ dayOfWeek, isWorking, startTime?, endTime? }> }` | Lưu toàn bộ lịch làm cố định 7 thứ (áp dụng ngay); **chặn (`409`)** nếu tắt ngày/thu hẹp giờ làm rơi lịch tương lai `CONFIRMED`/`IN_PROGRESS` ra ngoài lịch mới |
| `GET` | `/api/v1/barber/time-offs` | Query: `?from=&to=` | Xem danh sách các lịch nghỉ sắp tới/đã đăng ký của thợ |
| `POST` | `/api/v1/barber/time-offs` | `{ isFullDay: true, startDate, endDate, reason? }` hoặc `{ isFullDay: false, date, startTime, endTime, reason? }` | Đăng ký lịch nghỉ (áp dụng khóa slot ngay nếu trống lịch); **chặn (`409`)** nếu giao cắt lịch `CONFIRMED`/`IN_PROGRESS` |
| `DELETE` | `/api/v1/barber/time-offs/:id` | — | Hủy lịch nghỉ đã đăng ký, mở lại ngay các slot theo lịch cố định |
| `GET` | `/api/v1/barber/bookings` | Query: `?date=&status=` | Xem danh sách lịch hẹn được giao cho chính thợ |
| `PATCH` | `/api/v1/barber/bookings/:id/status` | `{ status: "IN_PROGRESS" \| "COMPLETED" \| "NO_SHOW" }` | Cập nhật trạng thái từ thời điểm `start_time` trở đi; **cấm `CANCELLED`** |

---

### 2.5. Nhóm Quản trị hệ thống (Admin Portal)

*Toàn bộ nhóm `/api/v1/admin/*` bắt buộc đã đăng nhập với `role = 'ADMIN'` và `is_active = true`.*

| Method | Endpoint | Request Body / Query | Mô tả & Quy tắc |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/admin/shop-config` | — | Đọc cấu hình hiện tại (`shop_config`) |
| `PUT` | `/api/v1/admin/shop-config` | `{ openTime, closeTime, workDays, cancelCutoffMinutes, minAdvanceBookingMinutes, maxAdvanceBookingDays }` | Cập nhật cấu hình quán và ngưỡng chính sách |
| `GET` | `/api/v1/admin/holidays` | Query: `?from=&to=` | Lấy danh sách ngày nghỉ |
| `POST` | `/api/v1/admin/holidays` | `{ closedDate, reason }` | Thêm ngày nghỉ; **chặn (`409`)** nếu ngày đó còn lịch `CONFIRMED`/`IN_PROGRESS` |
| `DELETE` | `/api/v1/admin/holidays/:closedDate` | — | Xóa ngày nghỉ theo `YYYY-MM-DD` |
| `GET` | `/api/v1/admin/services` | — | Xem toàn bộ gói dịch vụ (cả bật và tắt) |
| `POST` | `/api/v1/admin/services` | `{ name, description?, price, durationMinutes, isActive? }` | Tạo gói dịch vụ mới (`durationMinutes` chia hết cho 15) |
| `PATCH` | `/api/v1/admin/services/:id` | `{ name?, description?, price?, durationMinutes?, isActive? }` | Sửa thông tin hoặc bật/tắt gói dịch vụ (không ảnh hưởng snapshot lịch cũ) |
| `GET` | `/api/v1/admin/barbers` | — | Xem danh sách tài khoản Thợ (cả active và inactive) |
| `POST` | `/api/v1/admin/barbers` | `{ name, phoneNumber, password }` | Tạo tài khoản Thợ mới (`role = 'BARBER'`) |
| `PATCH` | `/api/v1/admin/barbers/:id` | `{ name?, isActive? }` | Cập nhật thông tin hoặc bật/tắt Thợ; **chặn tắt (`409`)** nếu thợ còn lịch `CONFIRMED`/`IN_PROGRESS` |
| `GET` | `/api/v1/admin/bookings` | Query: `?date=&from=&to=&barberId=&status=&phone=` | Xem và lọc toàn bộ lịch hẹn của quán |
| `PATCH` | `/api/v1/admin/bookings/:id/status` | `{ status }` | Admin điều chỉnh trạng thái lịch hẹn khi cần |
| `POST` | `/api/v1/admin/bookings/:id/cancel` | — | Admin hủy lịch hẹn (`CANCELLED`), giải phóng slot để xử lý ngoại lệ / mở khóa chỉnh lịch cố định, đăng ký nghỉ, thêm ngày nghỉ hoặc tắt thợ |

---

## 3. Bảng mã lỗi nghiệp vụ chuẩn (Domain Error Codes)

| HTTP Status | Mã lỗi (`error.code`) | Tình huống xảy ra |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Dữ liệu đầu vào không khớp schema Zod (sai định dạng ngày giờ, SĐT, thiếu trường...) |
| `401` | `UNAUTHORIZED` | Chưa đăng nhập hoặc phiên/token hết hạn |
| `403` | `FORBIDDEN` | Vai trò không đủ quyền hoặc thao tác trên tài nguyên không thuộc sở hữu |
| `403` | `FORBIDDEN_STATUS_TRANSITION` | Thợ cố chuyển lịch sang `CANCELLED` |
| `404` | `NOT_FOUND` | Không tìm thấy tài nguyên (`service`, `barber`, `timeOff`, `booking`) |
| `404` | `GUEST_VERIFICATION_FAILED` | Cặp `bookingCode` + `phoneNumber` không khớp (trả chung để không lộ dữ liệu theo SĐT) |
| `409` | `PHONE_ALREADY_EXISTS` | Đăng ký hoặc tạo thợ với SĐT đã tồn tại |
| `409` | `BOOKING_CONFLICT` | Khung giờ vừa bị người khác đặt hoặc không còn khả dụng |
| `409` | `CUSTOMER_OVERLAP` | Khách hàng đã có lịch hẹn hoạt động khác chồng chéo thời gian |
| `409` | `CANCEL_CUTOFF_EXCEEDED` | Đã quá thời hạn tối thiểu cho phép khách tự hủy hoặc đổi lịch |
| `409` | `BOOKING_ALREADY_LINKED` | Lịch Guest đã được liên kết với một tài khoản khác |
| `409` | `BOOKING_NOT_STARTED` | Thợ cố cập nhật trạng thái thực hiện trước thời điểm `start_time` |
| `409` | `INVALID_STATUS_TRANSITION` | Chuyển trạng thái không hợp lệ theo máy trạng thái |
| `409` | `TIME_OFF_OVERLAP` | Khoảng nghỉ mới chồng lấn với một lịch nghỉ đã đăng ký của cùng thợ |
| `409` | `WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS` | Thợ tắt ngày hoặc thu hẹp giờ làm cố định khiến lịch tương lai `CONFIRMED`/`IN_PROGRESS` bị rơi ra ngoài |
| `409` | `TIME_OFF_HAS_ACTIVE_BOOKINGS` | Thợ đăng ký nghỉ vào khoảng thời gian đang có lịch `CONFIRMED`/`IN_PROGRESS` |
| `409` | `BARBER_HAS_ACTIVE_BOOKINGS` | Admin vô hiệu hóa thợ đang còn lịch `CONFIRMED`/`IN_PROGRESS` |
| `409` | `HOLIDAY_HAS_ACTIVE_BOOKINGS` | Admin thêm ngày nghỉ vào ngày đang có lịch `CONFIRMED`/`IN_PROGRESS` |
| `422` | `SCHEDULE_OUTSIDE_SHOP_HOURS` | Giờ làm cố định của thợ vượt ra ngoài `[open_time, close_time]` của quán |
| `422` | `SLOT_UNAVAILABLE` | Khung giờ yêu cầu vi phạm điều kiện mở cửa, cửa sổ đặt lịch, lịch cố định hoặc rơi vào lịch nghỉ của thợ |
