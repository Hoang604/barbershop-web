# 02. Phân tích & Thiết kế Hệ thống (System Analysis & Design)

Tài liệu này mô tả kiến trúc tổng thể, sơ đồ máy trạng thái (State Machine), sơ đồ hoạt động (Activity), sơ đồ tuần tự (Sequence) và thiết kế luồng màn hình (Sitemap / UI Flow) cho **Barbershop Web**, bám sát các yêu cầu ở [01-srs.md](./01-srs.md) và cấu trúc monorepo hiện tại (`client/`, `server/`, `shared/`).

---

## 1. Kiến trúc hệ thống (System Architecture)

### 1.1. Kiến trúc tổng quan Client – Server

Hệ thống áp dụng mô hình **SPA (Single Page Application) + RESTful API + Relational Database** trong cùng một npm workspace:

```mermaid
flowchart LR
    subgraph Browser["Trình duyệt người dùng (Client)"]
        ReactApp["React 19 SPA (Vite 8)<br/>client/"]
        LocalStore["localStorage<br/>(Lưu booking_code + phone cho Guest)"]
        ReactApp <--> LocalStore
    end

    subgraph Shared["Gói dùng chung (@barbershop/shared)"]
        ZodSchemas["Zod Schemas & Domain Types<br/>shared/"]
    end

    subgraph Backend["Máy chủ API (Node.js >= 22 + Express 5)"]
        direction TB
        Router["Routes Layer<br/>(Định tuyến /api/v1/*)"]
        MW["Middleware Layer<br/>(CORS, JSON 100kb, Auth/RBAC, Zod Validation, Error Handler)"]
        Ctrl["Controllers Layer<br/>(Chuyển đổi HTTP Req/Res)"]
        Svc["Services Layer<br/>(Nghiệp vụ: Slot, Cutoff, Transition, Conflict, Lock)"]
        Repo["Repositories Layer<br/>(Truy vấn tham số hóa mysql2/promise)"]
        Router --> MW --> Ctrl --> Svc --> Repo
    end

    subgraph Database["Docker Container (barbershop-mysql)"]
        MySQL[("MySQL 8.4 InnoDB<br/>Port 3306")]
    end

    ReactApp -->|"HTTP/JSON (REST API)"| Router
    ZodSchemas -.->|"Import kiểu & schema"| ReactApp
    ZodSchemas -.->|"Import kiểu & validate đầu vào"| MW
    Repo -->|"TCP / SQL Transactions"| MySQL
```

### 1.2. Nguyên tắc phân tầng phía Backend (`server/`)
- **Middleware Layer**: Xác thực phiên đăng nhập (JWT qua `HttpOnly` cookie hoặc session token), phân quyền RBAC theo `users.role` (`ADMIN`, `BARBER`, `CUSTOMER`), kiểm tra tài khoản `is_active = true`, và xác thực payload đầu vào bằng schema từ `@barbershop/shared` (`zod`).
- **Controllers Layer**: Chỉ chịu trách nhiệm đọc dữ liệu đã validate từ `req`, gọi Service và trả mã HTTP/JSON chuẩn; không chứa logic tính slot hay SQL.
- **Services Layer**: Chứa toàn bộ bất biến nghiệp vụ (`BR-01` đến `BR-10`), quản lý ranh giới giao dịch (Transaction) và khóa đồng thời (Row Lock), tách theo 2 ranh giới sâu (Deep Modules):
  - **BarberAvailability Policy**: Đóng gói lịch cố định hàng tuần (`barber_weekly_schedules`), lịch nghỉ ngoại lệ (`barber_time_offs`), giờ mở cửa và ngày nghỉ quán; cung cấp hợp đồng suy dẫn khung giờ hiệu lực `(WeeklySchedule ∩ ShopHours) \ TimeOff` và kiểm tra tác động lên lịch hẹn đang hoạt động.
  - **Booking Lifecycle**: Tiêu thụ khung giờ hiệu lực từ `BarberAvailability` để tính lưới slot, thực thi khóa chống double-booking, đổi lịch nguyên tử, cutoff và máy trạng thái.
- **Repositories Layer**: Thực thi truy vấn SQL có tham số hóa qua `mysql2/promise` (chống SQL Injection), không nhúng quy tắc nghiệp vụ.

---

## 2. Sơ đồ máy trạng thái lịch hẹn (State Machine Diagram)

Vòng đời của cột `bookings.status` trong [001_initial_schema.sql](../server/db/migrations/001_initial_schema.sql#L84) tuân theo đúng quy tắc `BR-07`:

```mermaid
stateDiagram-v2
    [*] --> CONFIRMED : Khách đặt lịch hợp lệ\n(Instant Auto-Confirm)

    CONFIRMED --> IN_PROGRESS : Barber phụ trách [now >= start_time]\nhoặc Admin điều chỉnh
    CONFIRMED --> COMPLETED : Barber phụ trách [now >= start_time]\nhoặc Admin điều chỉnh
    CONFIRMED --> NO_SHOW : Barber phụ trách [now >= start_time]\nhoặc Admin điều chỉnh
    CONFIRMED --> CANCELLED : Khách [now <= start_time - cutoff]\nhoặc Admin hủy lịch

    IN_PROGRESS --> COMPLETED : Barber phụ trách [now >= start_time]\nhoặc Admin điều chỉnh
    IN_PROGRESS --> CANCELLED : Chỉ Admin hủy\n(khi xử lý ngoại lệ)

    COMPLETED --> [*]
    NO_SHOW --> [*]
    CANCELLED --> [*]
```

> **Ghi chú bất biến trạng thái**:
> - **Thợ (`BARBER`)** tuyệt đối không có cạnh chuyển sang `CANCELLED` (chặn lách quy tắc không được tự đăng ký nghỉ hay thu hẹp lịch cố định khi đang có lịch ở `BR-06`).
> - Các trạng thái `COMPLETED`, `NO_SHOW`, `CANCELLED` là trạng thái kết thúc (terminal states) đối với Khách và Thợ; chỉ Admin có thể thực hiện điều chỉnh ngoại lệ nếu cần thiết trong nghiệp vụ quản trị.
> - Chỉ các lịch ở trạng thái `CONFIRMED` hoặc `IN_PROGRESS` mới được tính là **lịch đang hoạt động (active bookings)** — chiếm slot trên lưới giờ và chặn thu hẹp lịch cố định, đăng ký lịch nghỉ, vô hiệu hóa thợ hoặc thêm ngày nghỉ quán.

---

## 3. Các sơ đồ hoạt động (Activity Diagrams)

### 3.1. Luồng tính khung giờ Trống/Bận và Đặt lịch hẹn (`UC-01`, `UC-02`)

```mermaid
flowchart TD
    Start(("Bắt đầu")) --> Choose["Khách chọn (service_id, barber_id, date)"]
    Choose --> CheckShop{"Ngày thuộc work_days\nvà KHÔNG thuộc shop_holidays?"}
    CheckShop -- "Không" --> AllBusy["Trả toàn bộ lưới là Bận / Quán nghỉ"]
    AllBusy --> End1(("Kết thúc"))

    CheckShop -- "Có" --> LoadData["Lấy shop_config, barber_weekly_schedules (thứ của ngày D),\nbarber_time_offs giao cắt ngày D và bookings active của thợ"]
    LoadData --> GenGrid["Suy dẫn khung giờ hiệu lực = (Lịch cố định ∩ Giờ quán) \\ Lịch nghỉ\nvà sinh các mốc t theo bước cố định 15 phút"]
    GenGrid --> EvalSlot{"Mỗi mốc t thỏa đồng thời:\n1. [t, t+dur] nằm trọn trong khung giờ hiệu lực của thợ\n2. t >= now + min_advance và <= max_days\n3. [t, t+dur] không giao lịch active của thợ?"}
    EvalSlot -- "Đúng" --> MarkFree["Đánh dấu mốc t = AVAILABLE (Trống)"]
    EvalSlot -- "Sai" --> MarkBusy["Đánh dấu mốc t = UNAVAILABLE (Bận, disable)"]
    MarkFree --> RenderGrid["Hiển thị lưới Trống / Bận trên UI"]
    MarkBusy --> RenderGrid

    RenderGrid --> Submit["Khách chọn 1 mốc Trống + nhập tên/SĐT\nvà nhấn Đặt lịch"]
    Submit --> BeginTx["Mở MySQL Transaction\nKhóa dòng thợ (SELECT ... FOR UPDATE)"]
    BeginTx --> ReCheck{"Kiểm tra lại gói active, thợ active,\n4 điều kiện slot & không tự trùng lịch khách?"}
    ReCheck -- "Vi phạm" --> Rollback["ROLLBACK & trả 409 Conflict\nUI làm mới lưới giờ"]
    Rollback --> End2(("Kết thúc"))

    ReCheck -- "Hợp lệ" --> InsertBooking["INSERT bookings (CONFIRMED + snapshot gói\n+ sinh booking_code duy nhất)"]
    InsertBooking --> Commit["COMMIT Transaction"]
    Commit --> IsGuest{"Người đặt là Guest?"}
    IsGuest -- "Có" --> SaveLocal["Lưu (booking_code, phone_number)\nvào localStorage trình duyệt"]
    IsGuest -- "Không" --> ShowDone["Hiển thị xác nhận lịch & mã đặt lịch"]
    SaveLocal --> ShowDone
    ShowDone --> End3(("Kết thúc"))
```

### 3.2. Luồng Hủy và Đổi lịch phía Khách hàng (`UC-03`)

```mermaid
flowchart TD
    Start(("Bắt đầu")) --> AuthType{"Khách đã đăng nhập Customer?"}
    AuthType -- "Có" --> VerifyOwner["Kiểm tra booking.customer_id == current_user.id"]
    AuthType -- "Không (Guest)" --> VerifyGuest["Kiểm tra khớp cả booking_code VÀ customer_phone_number"]

    VerifyOwner --> AuthOK{"Xác thực hợp lệ?"}
    VerifyGuest --> AuthOK
    AuthOK -- "Sai" --> RejectAuth["Trả 403/404 (Không tiết lộ thông tin lịch)"]
    RejectAuth --> End1(("Kết thúc"))

    AuthOK -- "Đúng" --> CheckStatus{"status == CONFIRMED?"}
    CheckStatus -- "Không" --> RejectStatus["Trả 409 INVALID_STATUS_TRANSITION"]
    RejectStatus --> End2(("Kết thúc"))

    CheckStatus -- "Có" --> CheckCutoff{"now <= start_time - cancel_cutoff_minutes?"}
    CheckCutoff -- "Quá hạn" --> RejectCutoff["Chặn thao tác (409 CANCEL_CUTOFF_EXCEEDED)\nHướng dẫn liên hệ quán/Admin"]
    RejectCutoff --> End3(("Kết thúc"))

    CheckCutoff -- "Trong hạn" --> ActionType{"Thao tác khách chọn?"}
    ActionType -- "Hủy lịch" --> DoCancel["Cập nhật status = CANCELLED\nGiải phóng slot cũ ngay lập tức"]
    DoCancel --> End4(("Kết thúc"))

    ActionType -- "Đổi lịch" --> LockNew["Mở Transaction\nKhóa thợ (thứ tự id tăng dần nếu đổi thợ)"]
    LockNew --> ValidateNew{"Slot mới thỏa 4 điều kiện\nvà khách không tự trùng lịch\n(loại trừ chính booking này)?"}
    ValidateNew -- "Không" --> RollbackNew["ROLLBACK (giữ nguyên lịch cũ)\nTrả 409 BOOKING_CONFLICT"]
    RollbackNew --> End5(("Kết thúc"))
    ValidateNew -- "Có" --> UpdateBooking["UPDATE bookings (barber_id, start_time mới)\nCOMMIT nguyên tử"]
    UpdateBooking --> End6(("Kết thúc"))
```

### 3.3. Luồng Thợ sửa lịch cố định hàng tuần & Đăng ký nghỉ (`UC-05`, quy tắc v1)

```mermaid
flowchart TD
    Start(("Bắt đầu")) --> Action{"Thao tác của Thợ?"}

    Action -- "Lưu lịch cố định (Thứ 2 – CN)" --> CheckShopHrs{"Mọi thứ is_working=true có\nstart_time/end_time nằm trọn trong giờ mở cửa quán?"}
    CheckShopHrs -- "Sai" --> ErrShopHrs["Trả 422 SCHEDULE_OUTSIDE_SHOP_HOURS"]
    ErrShopHrs --> End1(("Kết thúc"))
    CheckShopHrs -- "Đúng" --> TxWeekly["Mở Transaction + khóa dòng thợ (FOR UPDATE)"]
    TxWeekly --> CheckWeeklyConflict{"Có lịch tương lai CONFIRMED/IN_PROGRESS nào\nrơi ra ngoài lịch cố định mới?"}
    CheckWeeklyConflict -- "Có" --> BlockWeekly["ROLLBACK & trả 409 WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS\n(Yêu cầu Admin xử lý/hủy lịch trước)"]
    BlockWeekly --> End2(("Kết thúc"))
    CheckWeeklyConflict -- "Không" --> SaveWeekly["UPSERT 7 dòng barber_weekly_schedules\nCOMMIT Transaction"]
    SaveWeekly --> End3(("Kết thúc"))

    Action -- "Đăng ký lịch nghỉ\n(Cả ngày / Theo khung giờ)" --> CheckRange{"end_time > start_time\nvà không chồng lịch nghỉ đã có?"}
    CheckRange -- "Sai" --> ErrRange["Trả 400 / 409 TIME_OFF_OVERLAP"]
    ErrRange --> End4(("Kết thúc"))
    CheckRange -- "Đúng" --> TxOff["Mở Transaction + khóa dòng thợ (FOR UPDATE)"]
    TxOff --> CheckOffConflict{"Có lịch CONFIRMED/IN_PROGRESS của thợ\ngiao cắt khoảng [start_time, end_time)?"}
    CheckOffConflict -- "Có" --> BlockOff["ROLLBACK & trả 409 TIME_OFF_HAS_ACTIVE_BOOKINGS\n(Yêu cầu Admin hủy lịch trước)"]
    BlockOff --> End5(("Kết thúc"))
    CheckOffConflict -- "Không" --> SaveOff["INSERT barber_time_offs\nCOMMIT (khóa slot ngay lập tức)"]
    SaveOff --> End6(("Kết thúc"))
```

---

## 4. Các sơ đồ tuần tự (Sequence Diagrams)

### 4.1. Đặt lịch hẹn có khóa đồng thời chống Double-Booking

```mermaid
sequenceDiagram
    actor Guest as Khách hàng (Browser)
    participant UI as React SPA
    participant API as Express API (BookingController)
    participant Svc as BookingService
    participant DB as MySQL 8.4 (InnoDB)

    Guest->>UI: Chọn gói, thợ, mốc giờ Trống & nhấn Đặt lịch
    UI->>API: POST /api/v1/bookings {serviceId, barberId, startTime, customerName, phoneNumber}
    API->>API: Validate payload bằng Zod (@barbershop/shared)
    API->>Svc: createBooking(dto, currentUser?)

    Svc->>DB: BEGIN TRANSACTION
    Svc->>DB: SELECT id, is_active FROM users WHERE id = ? AND role = 'BARBER' FOR UPDATE
    Note over Svc,DB: Khóa dòng thợ tuần tự hóa mọi giao dịch đặt/đổi lịch cùng thợ

    Svc->>DB: Kiểm tra shop_config, shop_holidays, services(is_active), barber_weekly_schedules & barber_time_offs
    Svc->>DB: Kiểm tra overlap lịch active của thợ (idx_bookings_barber_status_time)
    Svc->>DB: Kiểm tra tự trùng lịch của khách (idx_bookings_phone_status_time / customer_id)

    alt Khung giờ vừa bị đặt hoặc tự trùng lịch
        Svc->>DB: ROLLBACK
        Svc-->>API: Throw ConflictError (BOOKING_CONFLICT / CUSTOMER_OVERLAP)
        API-->>UI: 409 Conflict { code, message }
        UI->>API: GET /api/v1/availability (Tự làm mới lưới Trống/Bận)
        UI-->>Guest: Thông báo khung giờ vừa được đặt, vui lòng chọn lại
    else Tất cả bất biến thỏa mãn
        Svc->>DB: INSERT INTO bookings (booking_code, snapshot gói, status='CONFIRMED', ...)
        Svc->>DB: COMMIT
        Svc-->>API: Trả về đối tượng Booking
        API-->>UI: 201 Created { booking }
        opt Nếu là Guest (chưa đăng nhập)
            UI->>UI: Lưu { bookingCode, phoneNumber } vào localStorage
        end
        UI-->>Guest: Hiển thị xác nhận lịch, mã đặt lịch & giá dự kiến trả tại quán
    end
```

### 4.2. Guest tra cứu và Customer liên kết lịch Guest vào tài khoản

```mermaid
sequenceDiagram
    actor User as Khách hàng
    participant UI as React SPA + localStorage
    participant API as Express API
    participant DB as MySQL 8.4

    Note over User,UI: Kịch bản A: Guest mở lại trình duyệt cũ để tra cứu
    User->>UI: Mở trang "Lịch của tôi"
    UI->>UI: Đọc danh sách { bookingCode, phoneNumber } từ localStorage
    UI->>API: POST /api/v1/bookings/guest/lookup { bookingCode, phoneNumber }
    API->>DB: SELECT * FROM bookings WHERE booking_code = ? AND customer_phone_number = ?
    alt Khớp
        DB-->>API: Bản ghi booking
        API-->>UI: 200 OK { booking }
        UI-->>User: Hiển thị chi tiết lịch + nút Đổi/Hủy (nếu còn trước cutoff)
    else Không khớp
        API-->>UI: 404 Not Found { code: "GUEST_VERIFICATION_FAILED" }
        UI-->>User: Báo không tìm thấy lịch phù hợp
    end

    Note over User,UI: Kịch bản B: Khách đã đăng nhập liên kết lịch Guest vào tài khoản
    User->>UI: Đăng nhập Customer & chọn "Liên kết lịch đã đặt"
    UI-->>User: Gợi ý các cặp từ localStorage hoặc cho nhập thủ công Mã + SĐT
    User->>UI: Xác nhận liên kết
    UI->>API: POST /api/v1/me/bookings/link-guest { bookingCode, phoneNumber } (kèm Auth)
    API->>DB: UPDATE bookings SET customer_id = ? WHERE booking_code = ? AND customer_phone_number = ? AND customer_id IS NULL
    alt affectedRows == 1
        API-->>UI: 200 OK { booking }
        UI->>UI: Xóa cặp đã liên kết khỏi localStorage
        UI-->>User: Hiển thị lịch trong danh sách tài khoản xuyên thiết bị
    else Không tìm thấy hoặc đã gắn tài khoản khác
        API-->>UI: 404/409 Lỗi xác thực hoặc đã liên kết
    end
```

### 4.3. Thợ cập nhật trạng thái thực hiện lịch hẹn

```mermaid
sequenceDiagram
    actor Barber as Thợ cắt tóc
    participant UI as Barber Portal (React)
    participant API as Express API (RBAC: BARBER)
    participant Svc as BookingService
    participant DB as MySQL 8.4

    Barber->>UI: Nhấn chuyển trạng thái lịch (vd: IN_PROGRESS / COMPLETED / NO_SHOW)
    UI->>API: PATCH /api/v1/barber/bookings/:id/status { status }
    API->>API: Kiểm tra Auth & role == 'BARBER' & Zod schema (chỉ nhận IN_PROGRESS | COMPLETED | NO_SHOW)
    API->>Svc: updateStatusByBarber(bookingId, barberId, targetStatus)
    Svc->>DB: SELECT * FROM bookings WHERE id = ?

    alt booking.barber_id != barberId
        Svc-->>API: 403 Forbidden
    else now < booking.start_time
        Svc-->>API: 409 BOOKING_NOT_STARTED
    else Chuyển đổi trạng thái không hợp lệ
        Svc-->>API: 409 INVALID_STATUS_TRANSITION
    else Hợp lệ
        Svc->>DB: UPDATE bookings SET status = ? WHERE id = ? AND status = ?
        Svc-->>API: 200 OK { booking }
        API-->>UI: Cập nhật hiển thị trạng thái mới
    end
```

---

## 5. Thiết kế Sitemap & Luồng giao diện (UI / Navigation Flow)

### 5.1. Sitemap theo vai trò

```mermaid
flowchart TB
    Root["/ (Trang chủ & Đặt lịch nhanh)"]

    subgraph PublicArea["Khu vực Công khai & Khách hàng"]
        P_Services["/services — Danh mục gói dịch vụ & giá"]
        P_Book["/book — Chọn Gói → Thợ → Ngày & Lưới giờ Trống/Bận → Xác nhận"]
        P_MyBookings["/my-bookings — Lịch của tôi (Auto localStorage / Tra cứu Mã+SĐT / Lịch sử Customer)"]
        P_Link["/my-bookings/link — Liên kết lịch Guest vào tài khoản"]
        P_Auth["/login & /register — Đăng nhập / Đăng ký Customer"]
    end

    subgraph BarberArea["Cổng Thợ cắt tóc (Role: BARBER)"]
        B_Schedule["/barber/bookings — Lịch hẹn được giao theo ngày & Cập nhật trạng thái"]
        B_Shifts["/barber/schedule — Lịch làm cố định hàng tuần & Đăng ký nghỉ"]
    end

    subgraph AdminArea["Cổng Quản trị (Role: ADMIN)"]
        A_Bookings["/admin/bookings — Quản lý, điều chỉnh trạng thái & hủy toàn bộ lịch hẹn"]
        A_Services["/admin/services — CRUD & bật/tắt gói dịch vụ"]
        A_Barbers["/admin/barbers — Tạo & kích hoạt/vô hiệu hóa tài khoản Thợ"]
        A_Config["/admin/config — Giờ mở cửa, ngày làm việc, ngưỡng cutoff & ngày nghỉ"]
    end

    Root --> P_Services
    Root --> P_Book
    Root --> P_MyBookings
    P_MyBookings --> P_Link
    Root --> P_Auth
    P_Auth -.->|"Nếu role = BARBER"| B_Schedule
    B_Schedule --- B_Shifts
    P_Auth -.->|"Nếu role = ADMIN"| A_Bookings
    A_Bookings --- A_Services
    A_Bookings --- A_Barbers
    A_Bookings --- A_Config
```

### 5.2. Quy chuẩn màn hình chọn khung giờ & lưu trữ Guest
1. **Lưới khung giờ Trống / Bận**:
   - Hiển thị đầy đủ các mốc từ `open_time` đến trước `close_time` theo bước cố định **15 phút** (`08:30`, `08:45`, `09:00`...).
   - Ô **Trống** (`status = "AVAILABLE"`): nền rõ ràng, có thể focus/click, hiển thị trạng thái đang chọn.
   - Ô **Bận / Không khả dụng** (`status = "UNAVAILABLE"`): màu trung tính, gắn nhãn "Bận" (hoặc lý do ngắn như "Ngoài ca" / "Đã qua giờ"), đặt thuộc tính `disabled` trên nút bấm.
2. **Lưu trữ trình duyệt (`localStorage`) cho Guest**:
   - Khóa đề xuất: `barbershop_guest_bookings_v1`.
   - Cấu trúc mảng JSON lưu cục bộ tối thiểu: `Array<{ bookingCode: string; phoneNumber: string; createdAt: string }>`.
   - Chỉ lưu thông tin tối thiểu để tra cứu lại lịch của chính trình duyệt đó; mọi dữ liệu hiển thị (trạng thái mới nhất, tên thợ, giờ hẹn) luôn tải trực tiếp từ server để tránh hiển thị dữ liệu cũ (stale).
