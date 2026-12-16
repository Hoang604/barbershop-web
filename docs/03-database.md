# 03. Thiết kế Cơ sở Dữ liệu (Database Design — MySQL 8.4)

Tài liệu này mô tả thiết kế mức quan niệm/logic (ERD), lược đồ vật lý (Physical Schema), từ điển dữ liệu (Data Dictionary) và cơ chế đảm bảo toàn vẹn đồng thời cho **Barbershop Web**, đối chiếu trực tiếp với nguồn migration thực tế tại [001_initial_schema.sql](../server/db/migrations/001_initial_schema.sql) và trình chạy migration tại [migrate.ts](../server/src/db/migrate.ts).

---

## 1. Tổng quan hạ tầng & Cơ chế Migration

- **Hệ quản trị CSDL**: MySQL **8.4** (InnoDB), chạy qua Docker Compose ([compose.yaml](../compose.yaml), container `barbershop-mysql`, port `3306`, volume bền vững `mysql_data`).
- **Driver kết nối**: `mysql2/promise` (`^3.26.0`).
- **Quản lý phiên bản schema**: Script `npm run db:migrate` chạy [server/src/db/migrate.ts](../server/src/db/migrate.ts):
  1. Giữ khóa phân tán ở mức MySQL bằng `GET_LOCK('barbershop_db_migrate', 10)` để tránh 2 tiến trình migrate chạy đè nhau (và giải phóng bằng `RELEASE_LOCK` trong khối `finally`).
  2. Khởi tạo bảng hệ thống `schema_migrations` nếu chưa có.
  3. Đọc các file `.sql` trong `server/db/migrations/` theo thứ tự từ điển, thực thi các file chưa có trong `schema_migrations` và ghi nhận lịch sử áp dụng.

---

## 2. Sơ đồ thực thể liên kết (ERD)

```mermaid
erDiagram
    users {
        BIGINT id PK
        VARCHAR_100 name
        VARCHAR_15 phone_number UK
        VARCHAR_255 password_hash
        ENUM role
        BOOLEAN is_active
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    services {
        BIGINT id PK
        VARCHAR_100 name
        VARCHAR_255 description
        BIGINT price
        SMALLINT duration_minutes
        BOOLEAN is_active
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    shop_config {
        TINYINT id PK
        TIME open_time
        TIME close_time
        SET work_days
        INT cancel_cutoff_minutes
        INT min_advance_booking_minutes
        SMALLINT max_advance_booking_days
        TIMESTAMP updated_at
    }

    shop_holidays {
        DATE closed_date PK
        VARCHAR_255 reason
        TIMESTAMP created_at
    }

    barber_weekly_schedules {
        BIGINT barber_id PK,FK
        ENUM barber_role FK
        ENUM day_of_week PK
        BOOLEAN is_working
        TIME start_time
        TIME end_time
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    barber_time_offs {
        BIGINT id PK
        BIGINT barber_id FK
        ENUM barber_role FK
        BOOLEAN is_full_day
        DATETIME start_time
        DATETIME end_time
        VARCHAR_255 reason
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    bookings {
        BIGINT id PK
        VARCHAR_32 booking_code UK
        BIGINT barber_id FK
        ENUM barber_role FK
        BIGINT customer_id FK
        VARCHAR_100 customer_name
        VARCHAR_15 customer_phone_number
        VARCHAR_255 note
        BIGINT service_id FK
        VARCHAR_100 service_name
        BIGINT service_price
        SMALLINT duration_minutes
        ENUM status
        DATETIME start_time
        DATETIME end_time
        TIMESTAMP created_at
        TIMESTAMP updated_at
    }

    users ||--o{ barber_weekly_schedules : "configures (BARBER)"
    users ||--o{ barber_time_offs : "registers_leave (BARBER)"
    users ||--o{ bookings : "assigned_to (BARBER)"
    users |o--o{ bookings : "owns (CUSTOMER, nullable)"
    services ||--o{ bookings : "booked_for"
```

> **Ghi chú về `shop_config` và `shop_holidays`**: Do hệ thống áp dụng mô hình 1 cơ sở duy nhất (**Single shop**), hai bảng này mang tính cấu hình toàn cục nên không cần khóa ngoại sang bảng `shops`.

---

## 3. Lược đồ vật lý & Từ điển dữ liệu (Data Dictionary)

### 3.1. Bảng `users`
Lưu trữ tài khoản của cả 3 vai trò (`ADMIN`, `BARBER`, `CUSTOMER`).

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK`, `AUTO_INCREMENT` | — | Định danh người dùng |
| `name` | `VARCHAR(100)` | `NOT NULL` | — | Họ tên hiển thị |
| `phone_number` | `VARCHAR(15)` | `NOT NULL`, `UNIQUE` (`uq_users_phone_number`) | — | Số điện thoại đăng nhập (duy nhất toàn hệ thống) |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | — | Chuỗi băm mật khẩu |
| `role` | `ENUM('ADMIN','BARBER','CUSTOMER')` | `NOT NULL` | — | Vai trò phân quyền |
| `is_active` | `BOOLEAN` | `NOT NULL` | `TRUE` | Trạng thái hoạt động (Admin bật/tắt thợ) |
| `created_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE` | Thời điểm cập nhật gần nhất |

- **Chỉ mục & khóa phụ**:
  - `UNIQUE KEY uq_users_phone_number (phone_number)`
  - `UNIQUE KEY uq_users_id_role (id, role)` — làm đích cho khóa ngoại tổng hợp nhằm ép cứng vai trò `'BARBER'` ở tầng DB.
  - `KEY idx_users_role_active (role, is_active)` — tối ưu truy vấn danh sách thợ đang hoạt động.

---

### 3.2. Bảng `services`
Danh mục gói dịch vụ của quán.

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK`, `AUTO_INCREMENT` | — | Định danh gói dịch vụ |
| `name` | `VARCHAR(100)` | `NOT NULL` | — | Tên gói dịch vụ |
| `description` | `VARCHAR(255)` | `NULL` | `NULL` | Mô tả ngắn tùy chọn hiển thị trên thẻ chọn gói (`NULL` khi Admin không nhập) |
| `price` | `BIGINT UNSIGNED` | `NOT NULL` | — | Giá gói (VND, số nguyên không âm) |
| `duration_minutes` | `SMALLINT UNSIGNED` | `NOT NULL`, `CHECK (> 0 AND % 15 = 0)` | — | Thời lượng cố định (phút, bội số của 15 phút khớp bước lưới) |
| `is_active` | `BOOLEAN` | `NOT NULL` | `TRUE` | Bật/tắt hiển thị đặt mới (không ảnh hưởng lịch cũ) |
| `created_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE` | Thời điểm cập nhật |

- **Ràng buộc & Chỉ mục**: `chk_services_duration_step (duration_minutes > 0 AND duration_minutes % 15 = 0)`, `KEY idx_services_active (is_active)`.

---

### 3.3. Bảng `shop_config`
Bảng cấu hình đơn (singleton) cho tiệm duy nhất.

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `TINYINT UNSIGNED` | `PK`, `CHECK (id = 1)` | `1` | Khóa singleton đảm bảo chỉ có tối đa 1 dòng cấu hình |
| `open_time` | `TIME` | `NOT NULL` | — | Giờ mở cửa hằng ngày |
| `close_time` | `TIME` | `NOT NULL`, `CHECK (close_time > open_time)` | — | Giờ đóng cửa hằng ngày |
| `work_days` | `SET('MON','TUE','WED','THU','FRI','SAT','SUN')` | `NOT NULL` | — | Tập các thứ trong tuần quán mở cửa |
| `cancel_cutoff_minutes` | `INT UNSIGNED` | `NOT NULL` | `120` | Ngưỡng tối thiểu (phút) trước giờ hẹn cho phép khách tự hủy/đổi |
| `min_advance_booking_minutes` | `INT UNSIGNED` | `NOT NULL` | `30` | Thời gian đặt trước tối thiểu (phút) tính từ hiện tại |
| `max_advance_booking_days` | `SMALLINT UNSIGNED` | `NOT NULL`, `CHECK (> 0)` | `30` | Cửa sổ đặt lịch tối đa (ngày) tính từ hôm nay |
| `updated_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE` | Thời điểm cập nhật cấu hình |

> **Ghi chú bước lưới giờ**: Lưới khung giờ Trống/Bận sử dụng hằng số cố định **15 phút** ở tầng nghiệp vụ (không đưa vào cấu hình Admin) để khớp bội số các gói dịch vụ (`30p`, `45p`, `60p`, `90p`) và tránh cấu hình nhầm.

---

### 3.4. Bảng `shop_holidays`
Danh sách ngày nghỉ lễ / ngày đóng cửa đột xuất.

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `closed_date` | `DATE` | `PK` | — | Ngày quán đóng cửa (duy nhất theo ngày) |
| `reason` | `VARCHAR(255)` | `NOT NULL` | — | Lý do nghỉ (hiển thị cho khách/thợ) |
| `created_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm tạo |

---

### 3.5. Bảng `barber_weekly_schedules`
Lịch làm việc cố định định kỳ theo 7 thứ trong tuần do từng thợ thiết lập 1 lần duy nhất (mỗi thợ tối đa 7 dòng cho `MON`..`SUN`).

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `barber_id` | `BIGINT UNSIGNED` | `PK` (tổng hợp), `NOT NULL`, `FK` | — | Mã thợ (`users.id`) |
| `barber_role` | `ENUM('ADMIN','BARBER','CUSTOMER')` | `NOT NULL`, `CHECK (= 'BARBER')`, `FK` | `'BARBER'` | Ép cứng vai trò thợ ở tầng DB |
| `day_of_week` | `ENUM('MON','TUE','WED','THU','FRI','SAT','SUN')` | `PK` (tổng hợp), `NOT NULL` | — | Thứ trong tuần |
| `is_working` | `BOOLEAN` | `NOT NULL` | `TRUE` | `TRUE` = làm việc cố định thứ đó; `FALSE` = ngày nghỉ cố định hàng tuần |
| `start_time` | `TIME` | `NULL` (chỉ `NULL` khi `is_working = FALSE`) | — | Giờ bắt đầu làm trong thứ đó |
| `end_time` | `TIME` | `NULL` (chỉ `NULL` khi `is_working = FALSE`, `CHECK > start_time` khi `TRUE`) | — | Giờ kết thúc làm trong thứ đó |
| `created_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm thiết lập |
| `updated_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE` | Thời điểm cập nhật gần nhất |

- **Khóa & Ràng buộc**:
  - `PRIMARY KEY (barber_id, day_of_week)` — truy cập trực tiếp theo thợ và thứ trong tuần, chống trùng thứ.
  - `chk_barber_weekly_hours`: `(is_working = FALSE AND start_time IS NULL AND end_time IS NULL) OR (is_working = TRUE AND start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)`.
  - `fk_barber_weekly_barber`: `FOREIGN KEY (barber_id, barber_role) REFERENCES users(id, role) ON DELETE RESTRICT ON UPDATE RESTRICT`.

---

### 3.6. Bảng `barber_time_offs`
Lịch nghỉ ngoại lệ do thợ tự đăng ký (hỗ trợ cả nghỉ nguyên ngày đơn/nhiều ngày lẫn nghỉ theo khung giờ trong ngày).

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK`, `AUTO_INCREMENT` | — | Định danh lịch nghỉ |
| `barber_id` | `BIGINT UNSIGNED` | `NOT NULL`, `FK` | — | Mã thợ (`users.id`) |
| `barber_role` | `ENUM('ADMIN','BARBER','CUSTOMER')` | `NOT NULL`, `CHECK (= 'BARBER')`, `FK` | `'BARBER'` | Ép cứng vai trò thợ ở tầng DB |
| `is_full_day` | `BOOLEAN` | `NOT NULL` | `TRUE` | `TRUE` = nghỉ nguyên ngày (1 hoặc nhiều ngày); `FALSE` = nghỉ theo khung giờ |
| `start_time` | `DATETIME` | `NOT NULL` | — | Mốc bắt đầu khoảng nghỉ (nửa mở `[start_time, end_time)`; nếu nghỉ cả ngày là `start_date 00:00:00`) |
| `end_time` | `DATETIME` | `NOT NULL`, `CHECK (end_time > start_time)` | — | Mốc kết thúc khoảng nghỉ (nếu nghỉ cả ngày là `(end_date + 1 ngày) 00:00:00`) |
| `reason` | `VARCHAR(255)` | `NULL` | `NULL` | Ghi chú lý do nghỉ tùy chọn (`NULL` nếu thợ không nhập) |
| `created_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE` | Thời điểm cập nhật |

- **Khóa ngoại & Chỉ mục**:
  - `fk_barber_time_offs_barber`: `FOREIGN KEY (barber_id, barber_role) REFERENCES users(id, role) ON DELETE RESTRICT ON UPDATE RESTRICT`.
  - `KEY idx_barber_time_offs_barber_time (barber_id, start_time, end_time)` — tối ưu trừ khoảng nghỉ khi tính lưới giờ và kiểm tra chồng lấn lịch nghỉ.

---

### 3.7. Bảng `bookings`
Lưu trữ toàn bộ lịch hẹn trực tuyến của cả Guest và Customer, kèm bản chụp (snapshot) gói dịch vụ.

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | `PK`, `AUTO_INCREMENT` | — | Định danh nội bộ |
| `booking_code` | `VARCHAR(32)` | `NOT NULL`, `UNIQUE` (`uq_bookings_code`) | — | Mã đặt lịch công khai dùng cho tra cứu/xác thực Guest |
| `barber_id` | `BIGINT UNSIGNED` | `NOT NULL`, `FK` | — | Mã thợ phụ trách (`users.id`) |
| `barber_role` | `ENUM('ADMIN','BARBER','CUSTOMER')` | `NOT NULL`, `CHECK (= 'BARBER')`, `FK` | `'BARBER'` | Ép cứng thợ phải có `role = 'BARBER'` |
| `customer_id` | `BIGINT UNSIGNED` | `NULL`, `FK -> users(id)` | `NULL` | Mã tài khoản khách; `NULL` khi là Guest chưa liên kết tài khoản |
| `customer_name` | `VARCHAR(100)` | `NOT NULL` | — | Tên khách tại thời điểm đặt |
| `customer_phone_number` | `VARCHAR(15)` | `NOT NULL` | — | SĐT liên hệ dùng xác thực Guest và kiểm tra tự trùng lịch |
| `note` | `VARCHAR(255)` | `NULL` | `NULL` | Ghi chú tùy chọn của khách gửi cho thợ (`NULL` khi khách không nhập) |
| `service_id` | `BIGINT UNSIGNED` | `NOT NULL`, `FK -> services(id)` | — | Tham chiếu gói dịch vụ gốc |
| `service_name` | `VARCHAR(100)` | `NOT NULL` | — | **Snapshot** tên gói tại thời điểm đặt (`BR-05`) |
| `service_price` | `BIGINT UNSIGNED` | `NOT NULL` | — | **Snapshot** giá gói (VND) tại thời điểm đặt (`BR-05`) |
| `duration_minutes` | `SMALLINT UNSIGNED` | `NOT NULL`, `CHECK (> 0)` | — | **Snapshot** thời lượng (phút) tại thời điểm đặt (`BR-05`) |
| `status` | `ENUM('CONFIRMED','IN_PROGRESS','COMPLETED','NO_SHOW','CANCELLED')` | `NOT NULL` | `'CONFIRMED'` | Trạng thái vòng đời lịch hẹn (`BR-07`) |
| `start_time` | `DATETIME` | `NOT NULL` | — | Thời điểm bắt đầu lịch hẹn |
| `end_time` | `DATETIME` | `GENERATED ALWAYS AS (DATE_ADD(start_time, INTERVAL duration_minutes MINUTE)) STORED NOT NULL` | *(tự tính)* | Thời điểm kết thúc lịch hẹn được MySQL tính và lưu sẵn để đánh chỉ mục overlap |
| `created_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm tạo lịch |
| `updated_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP ON UPDATE` | Thời điểm cập nhật |

- **Khóa ngoại (`ON DELETE RESTRICT`)**: Ngăn xóa cứng thợ, khách hoặc gói dịch vụ đã có lịch sử đặt lịch.
- **Chỉ mục tối ưu truy vấn**:
  - `uq_bookings_code (booking_code)` — tra cứu theo mã đặt lịch.
  - `idx_bookings_barber_status_time (barber_id, status, start_time, end_time)` — tính lưới Trống/Bận, kiểm tra chống double-booking và kiểm tra xung đột khi sửa lịch cố định / đăng ký nghỉ.
  - `idx_bookings_phone_status_time (customer_phone_number, status, start_time, end_time)` — kiểm tra tự trùng lịch của cùng 1 khách theo SĐT (`BR-08`).
  - `idx_bookings_customer_status_time (customer_id, status, start_time, end_time)` — truy vấn lịch sử của Customer và kiểm tra tự trùng lịch theo tài khoản (`BR-08`).

---

### 3.8. Bảng hệ thống `schema_migrations`
Do [server/src/db/migrate.ts](../server/src/db/migrate.ts#L69-L74) tự tạo để theo dõi lịch sử migration.

| Cột | Kiểu MySQL | Ràng buộc | Mặc định | Mô tả |
| :--- | :--- | :--- | :--- | :--- |
| `filename` | `VARCHAR(255)` | `PK` | — | Tên file migration đã chạy (vd: `001_initial_schema.sql`) |
| `applied_at` | `TIMESTAMP` | `NOT NULL` | `CURRENT_TIMESTAMP` | Thời điểm áp dụng thành công |

---

## 4. Chiến lược đảm bảo toàn vẹn & đồng thời

1. **Ép bất biến vai trò ở mức CSDL**: Nhờ cặp `UNIQUE KEY uq_users_id_role (id, role)` kết hợp `CHECK (barber_role = 'BARBER')` và khóa ngoại tổng hợp `(barber_id, barber_role) -> users(id, role)`, ngay cả khi code tầng ứng dụng có lỗi, MySQL vẫn từ chối gán tài khoản `CUSTOMER` hoặc `ADMIN` làm thợ trong `barber_weekly_schedules`, `barber_time_offs` hoặc `bookings`.
2. **Quy ước khoảng nửa mở `[start_time, end_time)` & cột sinh `end_time` dạng `STORED`**: Nghỉ nguyên ngày lưu từ `start_date 00:00:00` đến `(end_date + 1 ngày) 00:00:00`, thống nhất hoàn toàn với nghỉ theo khung giờ và `bookings.end_time` (`GENERATED ALWAYS AS ... STORED`), giúp mọi truy vấn giao cắt (`existing.start_time < new_end AND existing.end_time > new_start`) không gặp lỗi lệch 1 giây và tận dụng triệt để chỉ mục.
3. **Chống Double-Booking & Tự trùng lịch trên MySQL 8.4**:
   - Vì MySQL không có `EXCLUDE USING GIST` như PostgreSQL, tầng Service bắt buộc bọc các thao tác **đặt lịch**, **đổi lịch**, **cập nhật lịch cố định**, **đăng ký nghỉ** và **vô hiệu hóa thợ** trong InnoDB Transaction và khóa dòng thợ mục tiêu bằng `SELECT id FROM users WHERE id = ? AND role = 'BARBER' FOR UPDATE` (khi đổi lịch sang thợ khác, khóa cả 2 dòng thợ theo thứ tự `id` tăng dần để tránh deadlock).
   - Bên trong cùng transaction đã khóa, kiểm tra giao cắt trên 3 nhóm điều kiện: (a) nằm trọn trong `barber_weekly_schedules` giao giờ mở cửa quán và không giao `barber_time_offs`, (b) không giao lịch `CONFIRMED`/`IN_PROGRESS` của thợ, (c) không giao lịch `CONFIRMED`/`IN_PROGRESS` của cùng `customer_id` hoặc `customer_phone_number`.
4. **Ghi chú mở rộng cho migration tiếp theo**: Nếu hệ thống chọn xác thực bằng server-side session thay vì stateless signed JWT cookie, cần thêm migration `002_sessions.sql` (chứa bảng `sessions` có `token_hash`, `user_id`, `expires_at`, `revoked_at`).
