# 01. Đặc tả Yêu cầu Phần mềm (SRS — Software Requirements Specification)

Tài liệu này đặc tả đầy đủ bài toán, tác nhân, yêu cầu chức năng (FR), yêu cầu phi chức năng (NFR), sơ đồ Use-Case, đặc tả Use-Case và các quy tắc nghiệp vụ/bất biến cho hệ thống **Barbershop Web** (phiên bản **v1**).

---

## 1. Tổng quan bài toán

### 1.1. Mục tiêu
Xây dựng website quản lý và đặt lịch cắt tóc trực tuyến cho một tiệm cắt tóc (**Single shop**), giúp:
- **Khách hàng** (kể cả không đăng nhập) dễ dàng xem gói dịch vụ, quan sát toàn cảnh lịch trống/bận của từng thợ, đặt lịch xác nhận ngay và chủ động tra cứu/đổi/hủy lịch trước thời hạn.
- **Thợ (Barber)** thiết lập lịch làm việc cố định hàng tuần một lần duy nhất, chủ động đăng ký nghỉ khi có việc bận, theo dõi danh sách lịch hẹn được giao và cập nhật trạng thái thực hiện lịch hẹn.
- **Quản trị viên (Admin)** cấu hình giờ mở cửa, ngày nghỉ, danh mục gói dịch vụ, quản lý tài khoản thợ, chính sách đặt/hủy lịch và điều phối/hủy toàn bộ lịch hẹn trực tuyến.

### 1.2. Phạm vi hệ thống

| Thuộc phạm vi v1 (In-Scope) | Ngoài phạm vi v1 (Out-of-Scope) |
| :--- | :--- |
| 1 cơ sở duy nhất (Single shop), không có bước chọn chi nhánh. | Quản lý đa chi nhánh (Multi-branch). |
| Đặt lịch trực tuyến bởi cả **Guest** (lưu tra cứu trên `localStorage`) và **Customer** (có tài khoản), hỗ trợ liên kết lịch Guest vào tài khoản. | Đặt lịch tại quầy (Walk-in / POS). |
| Thanh toán tại quán (**Pay at shop**); website chỉ hiển thị giá gói và chi phí dự kiến. | Thanh toán trực tuyến, đặt cọc, cổng thanh toán, hoàn tiền. |
| Thông báo và trạng thái hiển thị trực tiếp trên Web UI (`localStorage` cho Guest). | Gửi thông báo qua Email, SMS, Zalo hoặc OTP. |
| Chọn đúng **1 gói dịch vụ cố định + 1 thợ cụ thể** mỗi lần đặt; mọi thợ đang hoạt động đều làm được mọi gói đang mở. | Đặt nhiều gói trong 1 lịch, chế độ "chọn bất kỳ thợ nào", ma trận kỹ năng theo từng thợ. |
| Thợ thiết lập **lịch làm việc cố định theo thứ trong tuần (Thứ 2 – CN)** một lần duy nhất (áp dụng ngay) và tự đăng ký **lịch nghỉ** (nguyên ngày hoặc theo khung giờ) khi bận; chặn thu hẹp/tắt ngày hoặc đăng ký nghỉ nếu vướng lịch hoạt động. | Quy trình Admin duyệt đơn nghỉ; tự động chuyển lịch sang thợ khác khi thợ nghỉ *(dự kiến v2)*. |
| Quản trị cấu hình quán, ngày nghỉ, gói dịch vụ, thợ, ngưỡng cutoff và xử lý/hủy lịch hẹn. | Báo cáo thống kê doanh thu, tính lương/hoa hồng thợ. |

---

## 2. Các tác nhân hệ thống (Actors)

| Tác nhân | Mã | Mô tả vai trò | Cơ chế định danh |
| :--- | :--- | :--- | :--- |
| **Khách vãng lai (Guest)** | `GUEST` | Khách không đăng nhập: xem dịch vụ/thợ/khung giờ, đặt lịch nhanh bằng tên và SĐT, tra cứu/hủy/đổi lịch trước hạn. | Không cần tài khoản; trình duyệt tự lưu `(booking_code, phone_number)` vào `localStorage`, hoặc nhập thủ công cặp `Mã đặt lịch + SĐT`. |
| **Khách hàng có tài khoản (Customer)** | `CUSTOMER` | Kế thừa mọi thao tác của Guest; bổ sung đăng ký/đăng nhập, quản lý lịch sử đặt lịch xuyên thiết bị và liên kết lịch đã đặt dưới dạng Guest vào tài khoản. | Tài khoản đăng ký công khai (`role = 'CUSTOMER'`), xác thực phiên/token. |
| **Thợ cắt tóc (Barber)** | `BARBER` | Thiết lập lịch làm việc cố định hàng tuần (Thứ 2 – CN), đăng ký/hủy lịch nghỉ (nguyên ngày hoặc theo khung giờ); xem danh sách lịch hẹn được giao; cập nhật trạng thái thực hiện lịch hẹn của chính mình từ giờ hẹn trở đi. | Tài khoản do Admin cấp (`role = 'BARBER'`), xác thực phiên/token. |
| **Quản trị viên (Admin)** | `ADMIN` | Cấu hình giờ mở cửa, ngưỡng đặt/hủy lịch, ngày nghỉ, danh mục gói dịch vụ, tài khoản thợ; xem, điều chỉnh trạng thái và là người duy nhất phía quán có quyền hủy lịch hẹn. | Tài khoản đặc quyền (`role = 'ADMIN'`), xác thực phiên/token. |

---

## 3. Yêu cầu chức năng (Functional Requirements)

### 3.1. Nhóm Công khai & Tra cứu khung giờ (Guest / Customer)
| Mã | Tên yêu cầu | Mô tả chi tiết | Tác nhân |
| :--- | :--- | :--- | :--- |
| `FR-01` | Xem thông tin quán & gói dịch vụ | Hiển thị giờ mở cửa, ngày làm việc trong tuần, ngày nghỉ sắp tới và danh sách các gói dịch vụ đang mở (`is_active = true`) kèm mô tả ngắn (nếu có), giá và thời lượng. | Guest, Customer |
| `FR-02` | Xem danh sách thợ đang hoạt động | Hiển thị danh sách các thợ có `role = 'BARBER'` và `is_active = true` để khách chọn khi đặt lịch. | Guest, Customer |
| `FR-03` | Xem lưới khung giờ Trống / Bận | Theo bộ `(service_id, barber_id, date)`, hiển thị toàn bộ lưới khung giờ theo bước cố định **15 phút** với hai trạng thái rõ ràng: **Trống** (cho phép chọn) và **Bận / Không khả dụng** (vô hiệu hóa chọn). | Guest, Customer |

### 3.2. Nhóm Đặt lịch & Quản lý lịch phía Khách hàng
| Mã | Tên yêu cầu | Mô tả chi tiết | Tác nhân |
| :--- | :--- | :--- | :--- |
| `FR-04` | Đặt lịch hẹn (Instant Auto-Confirm) | Khách chọn 1 gói dịch vụ, 1 thợ cụ thể, 1 khung giờ trống và nhập thông tin liên hệ (tên, SĐT, ghi chú cho thợ tùy chọn; nếu đã đăng nhập tự điền tên/SĐT từ hồ sơ). Hệ thống xác nhận ngay (`CONFIRMED`), sinh `booking_code` duy nhất và chụp snapshot gói dịch vụ. | Guest, Customer |
| `FR-05` | Lưu & hiển thị lịch Guest trên trình duyệt | Sau khi Guest đặt lịch thành công, frontend tự động lưu `(booking_code, phone_number)` vào `localStorage` để lần quay lại trên cùng trình duyệt tự hiển thị lịch mà không cần nhớ mã. | Guest |
| `FR-06` | Tra cứu lịch hẹn của Guest | Cho phép tra cứu chi tiết lịch bằng cách khớp đồng thời **Mã đặt lịch + Số điện thoại** (tự động từ `localStorage` hoặc nhập thủ công khi đổi trình duyệt/thiết bị). | Guest |
| `FR-07` | Tự hủy lịch trước cutoff | Khách (Guest qua Mã + SĐT, hoặc Customer sở hữu lịch) được tự chuyển lịch `CONFIRMED` sang `CANCELLED` khi còn trước ngưỡng `cancel_cutoff_minutes` so với `start_time`, giải phóng slot ngay lập tức. Quá hạn thì chặn và hướng dẫn liên hệ quán/Admin. | Guest, Customer |
| `FR-08` | Tự đổi lịch trước cutoff | Khách được chọn khung giờ trống mới (cùng hoặc khác ngày/thợ tùy lựa chọn hợp lệ) khi còn trước ngưỡng `cancel_cutoff_minutes`. Hệ thống giữ khung giờ mới và giải phóng khung giờ cũ một cách nguyên tử (atomic). | Guest, Customer |
| `FR-09` | Đăng ký & Đăng nhập tài khoản Khách | Đăng ký công khai bằng tên, SĐT duy nhất và mật khẩu (chỉ tạo `role = 'CUSTOMER'`); đăng nhập, đăng xuất và xem thông tin tài khoản hiện tại. | Guest, Customer |
| `FR-10` | Xem danh sách & lịch sử lịch hẹn | Customer đã đăng nhập xem toàn bộ các lịch hẹn thuộc `customer_id` của mình (sắp tới và lịch sử) xuyên thiết bị. | Customer |
| `FR-11` | Liên kết lịch Guest vào tài khoản Customer | Customer có thể gắn các lịch hẹn Guest (`customer_id IS NULL`) vào tài khoản của mình qua 2 cách: chọn từ danh sách lịch gợi ý lưu trong `localStorage` hiện tại hoặc nhập thủ công cặp `Mã đặt lịch + SĐT`. | Customer |

### 3.3. Nhóm Nghiệp vụ Thợ cắt tóc (Barber)
| Mã | Tên yêu cầu | Mô tả chi tiết | Tác nhân |
| :--- | :--- | :--- | :--- |
| `FR-12` | Thiết lập lịch làm cố định hàng tuần | Thợ thiết lập 1 lần duy nhất lịch làm việc định kỳ theo từng thứ trong tuần (`MON`–`SUN`): bật/tắt ngày làm việc và chọn khung giờ nằm trong giờ mở cửa quán (có thao tác áp nhanh theo giờ mở cửa quán). Lịch hợp lệ áp dụng ngay cho mọi tuần về sau; chặn tắt ngày hoặc thu hẹp giờ nếu có lịch hẹn tương lai `CONFIRMED`/`IN_PROGRESS` rơi ra ngoài lịch mới. | Barber |
| `FR-13` | Đăng ký & hủy lịch nghỉ (ngoại lệ) | Khi có việc bận, thợ đăng ký lịch nghỉ **nguyên ngày** (1 hoặc nhiều ngày) hoặc **theo khung giờ** (vd: sáng 08:30–12:00) kèm ghi chú tùy chọn. Áp dụng khóa slot ngay nếu không giao cắt lịch `CONFIRMED`/`IN_PROGRESS`; nếu vướng lịch thì chặn (`409`) và báo liên hệ Admin xử lý trước. Thợ có thể hủy lịch nghỉ đã tạo để mở lại slot theo lịch cố định. | Barber |
| `FR-14` | Xem danh sách lịch hẹn được giao | Thợ xem các lịch hẹn được gán cho chính mình (`barber_id = current_user.id`) lọc theo ngày và trạng thái. | Barber |
| `FR-15` | Cập nhật trạng thái thực hiện lịch hẹn | Chỉ từ thời điểm `start_time` trở đi và chỉ với lịch của chính mình, thợ được chuyển trạng thái: `CONFIRMED -> IN_PROGRESS`, `CONFIRMED/IN_PROGRESS -> COMPLETED`, `CONFIRMED -> NO_SHOW`. Hệ thống **chặn** thợ chuyển sang `CANCELLED`. | Barber |

### 3.4. Nhóm Quản trị hệ thống (Admin)
| Mã | Tên yêu cầu | Mô tả chi tiết | Tác nhân |
| :--- | :--- | :--- | :--- |
| `FR-16` | Cấu hình quán & chính sách đặt/hủy | Admin xem và cập nhật `shop_config`: giờ mở/đóng cửa (`open_time`, `close_time`), các ngày làm việc trong tuần (`work_days`), ngưỡng hủy/đổi lịch (`cancel_cutoff_minutes`), thời gian đặt trước tối thiểu (`min_advance_booking_minutes`) và cửa sổ đặt tối đa (`max_advance_booking_days`). | Admin |
| `FR-17` | Quản lý ngày nghỉ lễ / đóng cửa | Admin xem, thêm và xóa ngày nghỉ trong `shop_holidays`. Chặn thêm ngày nghỉ nếu ngày đó đang có lịch hẹn hoạt động (`CONFIRMED` / `IN_PROGRESS`) cho tới khi Admin xử lý/hủy các lịch bị ảnh hưởng. | Admin |
| `FR-18` | Quản lý danh mục gói dịch vụ | Admin tạo mới, chỉnh sửa (tên, mô tả ngắn tùy chọn, giá, thời lượng theo bội số 15 phút) và bật/tắt (`is_active`) gói dịch vụ mà không làm thay đổi snapshot của các lịch đã đặt trước đó. | Admin |
| `FR-19` | Quản lý tài khoản Thợ & Admin | Admin tạo tài khoản Thợ (hoặc Admin), kích hoạt hoặc vô hiệu hóa (`is_active`) tài khoản thợ. Chặn vô hiệu hóa thợ nếu thợ đó đang có lịch hẹn hoạt động chưa được xử lý/hủy. | Admin |
| `FR-20` | Quản lý & điều phối toàn bộ lịch hẹn | Admin xem, lọc toàn bộ lịch hẹn của quán; điều chỉnh trạng thái thực hiện khi cần; và là người duy nhất phía quán có quyền chuyển lịch sang `CANCELLED`. | Admin |

---

## 4. Yêu cầu phi chức năng (Non-Functional Requirements)

| Mã | Nhóm | Yêu cầu cụ thể |
| :--- | :--- | :--- |
| `NFR-01` | Đồng thời & Nhất quán | Chống đặt trùng lịch (**Anti-Double-Booking**): khi 2 yêu cầu cùng đặt một khung giờ trống của cùng 1 thợ đồng thời, tối đa 1 yêu cầu thành công; yêu cầu còn lại nhận lỗi xung đột rõ ràng (`409 Conflict`) và UI tự làm mới lưới giờ. |
| `NFR-02` | Tính nguyên tử (Atomicity) | Thao tác đổi lịch (reschedule) phải giữ slot mới và giải phóng slot cũ trong cùng 1 transaction; không được tồn tại trạng thái trung gian mất lịch cũ mà chưa giữ được lịch mới. |
| `NFR-03` | Toàn vẹn dữ liệu lịch sử | Mỗi lịch hẹn lưu snapshot tên gói, giá và thời lượng tại thời điểm đặt; không xóa cứng bản ghi thợ/dịch vụ/khách đã phát sinh lịch (`ON DELETE RESTRICT`). |
| `NFR-04` | Bảo mật & Phân quyền | Mật khẩu lưu dạng băm an toàn (`password_hash`, dùng thuật toán kháng vét cạn như Argon2/bcrypt/scrypt); kiểm soát quyền RBAC ở server theo đúng vai trò (`ADMIN`, `BARBER`, `CUSTOMER`); luồng đăng ký công khai không chấp nhận trường `role` từ client. |
| `NFR-05` | Bảo vệ thông tin Guest | Mọi thao tác tra cứu, đổi, hủy và liên kết lịch của Guest bắt buộc xác thực khớp đồng thời `booking_code` và `phone_number`; không truyền thông tin nhạy cảm lên URL query log. |
| `NFR-06` | Khả dụng & Trải nghiệm | Giao diện React hoạt động tốt trên cả màn hình máy tính và di động (Responsive); lưới giờ phân biệt trực quan giữa **Trống** và **Bận**, disable hoàn toàn ô bận. |
| `NFR-07` | Kiểm soát kiểu & Validation | Mọi dữ liệu đầu vào HTTP được xác thực ở biên bằng `zod` (chia sẻ qua `@barbershop/shared`), từ chối dữ liệu sai định dạng ngay tại tầng API với mã lỗi nhất quán. |
| `NFR-08` | Khả năng bảo trì | Tách biệt rõ `client/`, `server/`, `shared/`; CSDL quản lý phiên bản bằng SQL migration tuần tự có khóa chống chạy song song (`server/src/db/migrate.ts`). |

---

## 5. Sơ đồ Use-Case (Use-Case Diagrams)

### 5.1. Sơ đồ Use-Case tổng quát

```mermaid
flowchart LR
    Guest["Khách vãng lai (Guest)"]
    Customer["Khách hàng (Customer)"]
    Barber["Thợ cắt tóc (Barber)"]
    Admin["Quản trị viên (Admin)"]

    Customer -.->|"Kế thừa"| Guest

    subgraph System["Hệ thống Barbershop Web (v1)"]
        UC01(["UC-01: Xem dịch vụ, thợ & lưới giờ trống/bận"])
        UC02(["UC-02: Đặt lịch hẹn"])
        UC03(["UC-03: Tra cứu, đổi & hủy lịch hẹn"])
        UC04(["UC-04: Đăng ký, đăng nhập & liên kết lịch Guest"])
        UC05(["UC-05: Thiết lập lịch cố định hàng tuần & đăng ký nghỉ"])
        UC06(["UC-06: Xem lịch được giao & cập nhật trạng thái"])
        UC07(["UC-07: Quản lý cấu hình quán & ngày nghỉ"])
        UC08(["UC-08: Quản lý gói dịch vụ & tài khoản thợ"])
        UC09(["UC-09: Điều phối & hủy lịch hẹn toàn quán"])
    end

    Guest --- UC01
    Guest --- UC02
    Guest --- UC03
    Customer --- UC04

    Barber --- UC05
    Barber --- UC06

    Admin --- UC07
    Admin --- UC08
    Admin --- UC09
```

### 5.2. Sơ đồ Use-Case phân rã — Cụm Khách hàng (Guest & Customer)

```mermaid
flowchart LR
    Guest["Guest"]
    Customer["Customer"]
    Customer -.->|"Kế thừa"| Guest

    subgraph CustomerScope["Phân hệ Khách hàng"]
        UC_Browse(["Xem dịch vụ, thợ & giờ trống/bận"])
        UC_Book(["Đặt lịch hẹn"])
        UC_CheckSlot(["Kiểm tra bất biến slot & chống trùng lịch"])
        UC_SaveLocal(["Lưu mã đặt lịch + SĐT vào localStorage"])
        UC_Lookup(["Tra cứu chi tiết lịch hẹn"])
        UC_VerifyGuest(["Xác thực Mã đặt lịch + SĐT"])
        UC_Cancel(["Hủy lịch trước cutoff"])
        UC_Reschedule(["Đổi lịch trước cutoff"])
        UC_Auth(["Đăng ký / Đăng nhập tài khoản"])
        UC_History(["Xem lịch sử đặt lịch"])
        UC_LinkGuest(["Liên kết lịch Guest vào tài khoản"])
    end

    Guest --- UC_Browse
    Guest --- UC_Book
    Guest --- UC_Lookup
    Guest --- UC_Cancel
    Guest --- UC_Reschedule

    Customer --- UC_Auth
    Customer --- UC_History
    Customer --- UC_LinkGuest

    UC_Book -.->|"<<include>>"| UC_CheckSlot
    UC_SaveLocal -.->|"<<extend>> (khi là Guest)"| UC_Book
    UC_Lookup -.->|"<<include>> (với Guest)"| UC_VerifyGuest
    UC_Cancel -.->|"<<include>>"| UC_VerifyGuest
    UC_Reschedule -.->|"<<include>>"| UC_CheckSlot
    UC_LinkGuest -.->|"<<include>>"| UC_VerifyGuest
```

### 5.3. Sơ đồ Use-Case phân rã — Cụm Nội bộ quán (Barber & Admin)

```mermaid
flowchart LR
    Barber["Barber"]
    Admin["Admin"]

    subgraph StaffScope["Phân hệ Nội bộ quán"]
        UC_Login(["Đăng nhập hệ thống"])
        UC_ShiftReg(["Thiết lập lịch làm cố định (Thứ 2 – CN)"])
        UC_ShiftMod(["Đăng ký & hủy lịch nghỉ (cả ngày / theo giờ)"])
        UC_ShiftCheck(["Kiểm tra xung đột lịch hoạt động"])
        UC_BarberView(["Xem lịch hẹn được giao"])
        UC_BarberStatus(["Cập nhật trạng thái thực hiện"])
        UC_Config(["Cấu hình giờ mở cửa & ngưỡng cutoff"])
        UC_Holiday(["Quản lý ngày nghỉ quán"])
        UC_Service(["Quản lý danh mục gói dịch vụ"])
        UC_BarberAcc(["Cấp & kích hoạt/vô hiệu hóa tài khoản Thợ"])
        UC_AdminBook(["Xem, điều chỉnh trạng thái & hủy lịch"])
    end

    Barber --- UC_Login
    Barber --- UC_ShiftReg
    Barber --- UC_ShiftMod
    Barber --- UC_BarberView
    Barber --- UC_BarberStatus

    Admin --- UC_Login
    Admin --- UC_Config
    Admin --- UC_Holiday
    Admin --- UC_Service
    Admin --- UC_BarberAcc
    Admin --- UC_AdminBook

    UC_ShiftReg -.->|"<<include>> (khi thu hẹp/tắt ngày)"| UC_ShiftCheck
    UC_ShiftMod -.->|"<<include>> (khi tạo lịch nghỉ)"| UC_ShiftCheck
    UC_Holiday -.->|"<<include>> (khi thêm ngày nghỉ)"| UC_ShiftCheck
    UC_BarberAcc -.->|"<<include>> (khi vô hiệu hóa thợ)"| UC_ShiftCheck
```

---

## 6. Đặc tả Use-Case chi tiết (Use-Case Specifications)

### UC-01: Xem gói dịch vụ, thợ và lưới khung giờ Trống / Bận
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-01` — Xem gói dịch vụ, thợ và lưới khung giờ Trống / Bận |
| **Tác nhân** | Guest, Customer |
| **Tiền điều kiện** | Quán đã có cấu hình `shop_config`, có ít nhất 1 gói dịch vụ và 1 thợ đang hoạt động. |
| **Hậu điều kiện** | Người dùng nhìn thấy toàn bộ lưới giờ của ngày đã chọn, phân biệt rõ trạng thái `AVAILABLE` (Trống) và `UNAVAILABLE` (Bận). |
| **Luồng chính** | 1. Khách mở trang đặt lịch.<br>2. Hệ thống tải và hiển thị danh sách gói dịch vụ đang mở và danh sách thợ đang hoạt động.<br>3. Khách chọn 1 gói dịch vụ, 1 thợ cụ thể và 1 ngày.<br>4. Hệ thống tính toán tất cả mốc giờ trên lưới bước cố định **15 phút** trong khoảng `[open_time, close_time)` theo đủ 4 điều kiện ở `BR-03`.<br>5. Giao diện hiển thị các ô Trống (cho phép click) và các ô Bận (vô hiệu hóa click). |
| **Luồng ngoại lệ** | - **E1 (Ngày nghỉ / Quán đóng cửa)**: Toàn bộ lưới hiển thị trạng thái đóng cửa/bận và thông báo lý do ngày nghỉ (nếu có).<br>- **E2 (Thợ nghỉ cố định thứ đó hoặc đã đăng ký lịch nghỉ)**: Toàn bộ khung giờ bị phủ nghỉ hiển thị Bận / Không khả dụng.<br>- **E3 (Ngày ngoài cửa sổ đặt lịch tối đa)**: Không cho chọn hoặc tất cả ô ở trạng thái không khả dụng. |

### UC-02: Đặt lịch hẹn
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-02` — Đặt lịch hẹn (Instant Auto-Confirm) |
| **Tác nhân** | Guest, Customer |
| **Tiền điều kiện** | Khách đã chọn bộ `(service_id, barber_id, start_time)` đang ở trạng thái Trống từ `UC-01`. |
| **Hậu điều kiện** | 1 bản ghi lịch hẹn ở trạng thái `CONFIRMED` được tạo kèm `booking_code` duy nhất và snapshot gói dịch vụ. Nếu là Guest, trình duyệt lưu `(booking_code, phone_number)` vào `localStorage`. |
| **Luồng chính** | 1. Khách chọn 1 mốc giờ Trống và nhập tên, số điện thoại (Customer đã đăng nhập được điền sẵn và vẫn có thể xác nhận).<br>2. Khách nhấn xác nhận đặt lịch.<br>3. Server mở transaction, khóa tài nguyên lịch của thợ, kiểm tra lại đủ 4 điều kiện slot (`BR-03`), kiểm tra thợ/gói còn hoạt động và kiểm tra khách không tự trùng lịch (`BR-08`).<br>4. Server lưu bản ghi `bookings` với snapshot `(service_name, service_price, duration_minutes)`, trạng thái `CONFIRMED`, sinh `booking_code` duy nhất và commit.<br>5. Frontend hiển thị màn hình xác nhận (mã đặt lịch, chi phí ước tính thanh toán tại quán); nếu là Guest thì lưu `(booking_code, phone_number)` vào `localStorage`. |
| **Luồng ngoại lệ** | - **E1 (Tranh chấp đồng thời — Double Booking)**: Slot vừa bị người khác đặt trước khi commit → Server trả `409 Conflict` (`BOOKING_CONFLICT`), UI báo khung giờ vừa được đặt và tự tải lại lưới giờ.<br>- **E2 (Khách tự trùng lịch)**: Cùng `customer_id` hoặc cùng `customer_phone_number` đã có lịch hoạt động giao cắt thời gian → Server từ chối (`409 CUSTOMER_OVERLAP`).<br>- **E3 (Dữ liệu đầu vào không hợp lệ)**: SĐT/tên sai định dạng hoặc gói/thợ đã bị tắt → Trả `400`/`422`. |

### UC-03: Tra cứu, đổi và hủy lịch hẹn (Khách hàng)
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-03` — Tra cứu, đổi và hủy lịch hẹn |
| **Tác nhân** | Guest, Customer |
| **Tiền điều kiện** | Lịch hẹn đã tồn tại trong hệ thống. |
| **Hậu điều kiện** | Thông tin lịch được hiển thị; nếu hủy thành công trạng thái thành `CANCELLED` và slot cũ được giải phóng; nếu đổi thành công lịch chuyển sang khung giờ mới một cách nguyên tử. |
| **Luồng chính** | **A. Tra cứu**:<br>1. Guest mở mục "Lịch của tôi": UI tự đọc danh sách `(booking_code, phone_number)` từ `localStorage` để tải chi tiết, hoặc Guest nhập thủ công `Mã đặt lịch + SĐT`. Customer đã đăng nhập xem trực tiếp từ danh sách lịch của tài khoản.<br>2. Hệ thống xác thực khớp đúng cặp `Mã + SĐT` (hoặc `customer_id`) và trả về chi tiết lịch.<br>**B. Hủy lịch**:<br>3. Khách chọn Hủy lịch → Server kiểm tra lịch đang ở `CONFIRMED` và `now <= start_time - cancel_cutoff_minutes`.<br>4. Server cập nhật `status = 'CANCELLED'`, giải phóng slot ngay lập tức.<br>**C. Đổi lịch**:<br>5. Khách chọn Đổi lịch và chọn khung giờ Trống mới.<br>6. Server mở transaction, kiểm tra lịch đang `CONFIRMED` và trước cutoff, khóa tài nguyên, xác nhận slot mới hợp lệ và không tự trùng lịch (loại trừ chính lịch đang đổi), cập nhật `start_time` (và `barber_id` nếu đổi thợ) một cách nguyên tử. |
| **Luồng ngoại lệ** | - **E1 (Sai Mã đặt lịch hoặc SĐT)**: Server từ chối truy cập (`404` / `403 GUEST_VERIFICATION_FAILED`), không tiết lộ lịch tồn tại hay không theo SĐT.<br>- **E2 (Quá thời hạn cutoff)**: `now > start_time - cancel_cutoff_minutes` → Server chặn (`409 CANCEL_CUTOFF_EXCEEDED`), UI hiển thị thông báo yêu cầu liên hệ trực tiếp quán/Admin.<br>- **E3 (Lịch đã hoàn tất/đang làm/đã hủy)**: Không cho phép đổi hoặc hủy (`409 INVALID_STATUS_TRANSITION`).<br>- **E4 (Slot mới vừa bị người khác đặt)**: Transaction rollback, giữ nguyên lịch cũ và báo chọn lại giờ mới. |

### UC-04: Đăng ký, đăng nhập và liên kết lịch Guest vào tài khoản Customer
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-04` — Đăng ký, đăng nhập và liên kết lịch Guest |
| **Tác nhân** | Guest (khi đăng ký/đăng nhập), Customer (khi liên kết lịch) |
| **Tiền điều kiện** | SĐT chưa tồn tại khi đăng ký; đã đăng nhập tài khoản Customer khi liên kết lịch Guest. |
| **Hậu điều kiện** | Tài khoản Customer được tạo/đăng nhập; các lịch Guest hợp lệ được gán `customer_id = current_user.id`. |
| **Luồng chính** | 1. Khách đăng ký với tên, SĐT, mật khẩu → Server hash mật khẩu, lưu `users` với `role = 'CUSTOMER'`, trả phiên đăng nhập.<br>2. Khi Customer mở mục liên kết lịch Guest, frontend kiểm tra `localStorage` và gợi ý các cặp `(booking_code, phone_number)` đã lưu, đồng thời cho phép nhập thủ công.<br>3. Customer gửi yêu cầu liên kết kèm `(booking_code, phone_number)`.<br>4. Server xác thực cặp `(booking_code, phone_number)` khớp một lịch đang có `customer_id IS NULL`.<br>5. Server cập nhật `customer_id = current_user.id` và trả thông báo thành công; frontend có thể xóa cặp đã liên kết khỏi `localStorage`. |
| **Luồng ngoại lệ** | - **E1 (Trùng SĐT khi đăng ký)**: Trả `409 PHONE_ALREADY_EXISTS`.<br>- **E2 (Lịch không tồn tại hoặc sai SĐT)**: Trả lỗi xác thực không khớp.<br>- **E3 (Lịch đã gắn với tài khoản khác)**: Từ chối liên kết (`409 BOOKING_ALREADY_LINKED`). |

### UC-05: Thợ thiết lập lịch làm cố định hàng tuần & đăng ký nghỉ
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-05` — Thiết lập lịch làm cố định hàng tuần & đăng ký lịch nghỉ |
| **Tác nhân** | Barber |
| **Tiền điều kiện** | Thợ đã đăng nhập (`role = 'BARBER'`, `is_active = true`). |
| **Hậu điều kiện** | Lịch làm cố định 7 thứ (`barber_weekly_schedules`) hoặc lịch nghỉ ngoại lệ (`barber_time_offs`) được cập nhật và áp dụng tức thì lên lưới khung giờ trống/bận. |
| **Luồng chính** | **A. Thiết lập / Sửa lịch làm cố định (1 lần duy nhất)**:<br>1. Thợ mở phần "Lịch làm cố định hàng tuần", bật/tắt từng thứ (`MON`–`SUN`) và chỉnh khung giờ (hoặc bấm "Áp theo giờ mở cửa quán" để điền nhanh).<br>2. Server kiểm tra mọi ngày có `is_working = true` đều có khung giờ nằm trọn trong `[shop_config.open_time, shop_config.close_time]` và `end_time > start_time`.<br>3. Nếu thợ tắt một thứ hoặc thu hẹp giờ so với trước, server kiểm tra mọi lịch hẹn tương lai `CONFIRMED`/`IN_PROGRESS` của thợ xem có lịch nào rơi ra ngoài lịch cố định mới không.<br>4. Nếu hợp lệ, server lưu `barber_weekly_schedules`; mọi ngày trong cửa sổ đặt lịch tự động mở slot theo lịch này mà không cần đăng ký lại từng ngày.<br>**B. Đăng ký / Hủy lịch nghỉ khi bận**:<br>5. Thợ mở form "Đăng ký nghỉ", giữ mặc định toggle "Nghỉ cả ngày" (chọn từ ngày–đến ngày) hoặc tắt toggle để chọn khung giờ nghỉ trong ngày, kèm ghi chú tùy chọn.<br>6. Server kiểm tra khoảng nghỉ hợp lệ (`end_time > start_time`), không chồng lấn lịch nghỉ đã tồn tại và không giao cắt lịch hẹn `CONFIRMED`/`IN_PROGRESS` của thợ.<br>7. Server lưu `barber_time_offs` và trừ ngay khoảng nghỉ khỏi khung giờ khả dụng. Khi kế hoạch thay đổi, thợ có thể xóa lịch nghỉ đã tạo để mở lại slot ngay lập tức. |
| **Luồng ngoại lệ** | - **E1 (Giờ cố định vượt khung giờ mở cửa quán)**: Từ chối (`422 SCHEDULE_OUTSIDE_SHOP_HOURS`).<br>- **E2 (Thu hẹp/tắt ngày cố định vướng lịch tương lai)**: Chặn (`409 WEEKLY_SCHEDULE_HAS_ACTIVE_BOOKINGS`), trả danh sách lịch bị ảnh hưởng và yêu cầu liên hệ Admin hủy/xử lý trước.<br>- **E3 (Khoảng nghỉ vướng lịch hoạt động — quy tắc v1)**: Chặn (`409 TIME_OFF_HAS_ACTIVE_BOOKINGS`), trả danh sách lịch bị ảnh hưởng và yêu cầu liên hệ Admin xử lý trước.<br>- **E4 (Trùng khoảng nghỉ đã đăng ký)**: Từ chối (`409 TIME_OFF_OVERLAP`). |

### UC-06: Thợ xem lịch được giao và cập nhật trạng thái thực hiện
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-06` — Cập nhật trạng thái thực hiện lịch hẹn |
| **Tác nhân** | Barber |
| **Tiền điều kiện** | Thợ đã đăng nhập và lịch hẹn thuộc `barber_id` của chính thợ đó. |
| **Hậu điều kiện** | Trạng thái lịch hẹn được cập nhật hợp lệ trong `bookings`. |
| **Luồng chính** | 1. Thợ mở danh sách lịch hẹn của mình (lọc theo ngày/trạng thái).<br>2. Tại một lịch hẹn, thợ chọn chuyển trạng thái (`IN_PROGRESS`, `COMPLETED` hoặc `NO_SHOW`).<br>3. Server kiểm tra: (a) lịch thuộc về thợ hiện tại, (b) `now >= booking.start_time`, (c) chuyển đổi nằm trong tập hợp lệ của Thợ (`CONFIRMED -> IN_PROGRESS`, `CONFIRMED/IN_PROGRESS -> COMPLETED`, `CONFIRMED -> NO_SHOW`).<br>4. Server lưu trạng thái mới và trả kết quả. |
| **Luồng ngoại lệ** | - **E1 (Chưa đến giờ hẹn)**: `now < booking.start_time` → Chặn (`409 BOOKING_NOT_STARTED`).<br>- **E2 (Thợ cố chuyển sang `CANCELLED`)**: Chặn (`403 FORBIDDEN_STATUS_TRANSITION`) để không lách luật sửa/hủy ca.<br>- **E3 (Lịch không thuộc thợ này)**: Trả `403 Forbidden`.<br>- **E4 (Chuyển từ trạng thái kết thúc `COMPLETED`/`NO_SHOW`/`CANCELLED`)**: Chặn (`409 INVALID_STATUS_TRANSITION`). |

### UC-07 / UC-08 / UC-09: Quản trị cấu hình, danh mục và điều phối lịch (Admin)
| Thuộc tính | Nội dung |
| :--- | :--- |
| **Mã / Tên** | `UC-07/08/09` — Quản trị toàn hệ thống (Admin) |
| **Tác nhân** | Admin |
| **Tiền điều kiện** | Đã đăng nhập tài khoản `role = 'ADMIN'`. |
| **Hậu điều kiện** | Cấu hình quán, ngày nghỉ, gói dịch vụ, tài khoản thợ hoặc trạng thái lịch hẹn được cập nhật mà không tạo ra lịch hẹn "mồ côi". |
| **Luồng chính** | 1. **Cấu hình quán (`UC-07`)**: Cập nhật `shop_config` (đảm bảo `close_time > open_time`, `max_advance_booking_days > 0`); thêm/xóa ngày nghỉ trong `shop_holidays`.<br>2. **Dịch vụ & Thợ (`UC-08`)**: Tạo/sửa/bật-tắt `services`; tạo tài khoản `BARBER`/`ADMIN`, kích hoạt hoặc vô hiệu hóa tài khoản thợ.<br>3. **Điều phối lịch (`UC-09`)**: Xem toàn bộ lịch hẹn; điều chỉnh trạng thái thực hiện khi cần; hủy lịch hẹn (`CANCELLED`) của khách khi có yêu cầu quá cutoff hoặc cần xử lý trước khi sửa lịch cố định/đăng ký nghỉ/vô hiệu hóa thợ/thêm ngày nghỉ. |
| **Luồng ngoại lệ** | - **E1 (Thêm ngày nghỉ khi còn lịch hoạt động)**: Chặn (`409 HOLIDAY_HAS_ACTIVE_BOOKINGS`), yêu cầu Admin hủy các lịch bị ảnh hưởng trước.<br>- **E2 (Vô hiệu hóa thợ khi còn lịch hoạt động)**: Chặn (`409 BARBER_HAS_ACTIVE_BOOKINGS`), yêu cầu Admin xử lý/hủy các lịch bị ảnh hưởng trước.<br>- **E3 (Tác nhân không phải Admin)**: Từ chối `403 Forbidden`. |

---

## 7. Tổng hợp Quy tắc nghiệp vụ & Bất biến (Business Rules & Invariants)

| Mã | Tên quy tắc | Nội dung bất biến | Truy vết thiết kế |
| :--- | :--- | :--- | :--- |
| `BR-01` | Cấp phát tài khoản đặc quyền | Chỉ Admin được tạo/kích hoạt/vô hiệu hóa tài khoản `BARBER` hoặc cấp quyền `ADMIN`; đăng ký công khai chỉ tạo `CUSTOMER`. | `04-api.md`, `05-testing.md` |
| `BR-02` | Xác thực kép cho Guest | Mọi thao tác tra cứu, hủy, đổi và liên kết lịch của Guest bắt buộc khớp cả `booking_code` và `phone_number`. | `02-design.md`, `04-api.md` |
| `BR-03` | 4 điều kiện khung giờ Trống | Với `(service, barber, date)`, mốc `t` là **Trống** khi và chỉ khi: (1) ngày đó quán mở cửa (thuộc `work_days`, không nằm trong `shop_holidays`), (2) `[t, t + duration]` nằm trọn trong khung giờ hiệu lực của thợ `(lịch cố định thứ đó ∩ giờ mở cửa quán) \ lịch nghỉ barber_time_offs`, (3) `t` thỏa `min_advance_booking_minutes` và `max_advance_booking_days` (không ở quá khứ), (4) `[t, t + duration]` không giao cắt với bất kỳ lịch `CONFIRMED`/`IN_PROGRESS` nào của thợ. | `02-design.md`, `03-database.md` |
| `BR-04` | Chống đặt trùng lịch | 2 yêu cầu đồng thời vào cùng khung giờ của cùng 1 thợ chỉ có tối đa 1 yêu cầu thành công; yêu cầu còn lại bị từ chối rõ ràng. | `02-design.md`, `03-database.md` |
| `BR-05` | Snapshot dữ liệu lịch sử | Lịch hẹn lưu bản chụp `service_name`, `service_price`, `duration_minutes` lúc đặt; sửa/ẩn gói sau đó không ảnh hưởng lịch cũ. | `03-database.md` |
| `BR-06` | Không làm "mồ côi" lịch hẹn | Chặn vô hiệu hóa thợ, chặn thêm ngày nghỉ quán, chặn thợ tắt/thu hẹp lịch làm cố định và chặn thợ đăng ký lịch nghỉ nếu còn lịch `CONFIRMED`/`IN_PROGRESS` bị rơi ra ngoài khung giờ hiệu lực. | `02-design.md`, `04-api.md` |
| `BR-07` | Vòng đời trạng thái & Quyền chuyển | Trạng thái hợp lệ: `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `NO_SHOW`, `CANCELLED`. Thợ chỉ chuyển `IN_PROGRESS`/`COMPLETED`/`NO_SHOW` cho lịch của mình từ `start_time` trở đi và không được chuyển `CANCELLED`. Khách chỉ `CANCELLED` trước cutoff. Admin có quyền điều chỉnh trạng thái và hủy lịch. | `02-design.md`, `03-database.md` |
| `BR-08` | Chống tự trùng lịch của cùng 1 khách | Một khách hàng (cùng `customer_id` hoặc cùng `customer_phone_number`) không được giữ đồng thời 2 lịch `CONFIRMED`/`IN_PROGRESS` có khoảng thời gian giao cắt nhau. | `02-design.md`, `03-database.md` |
| `BR-09` | Đổi lịch nguyên tử | Đổi lịch hợp lệ (trước cutoff) giữ khung giờ mới và giải phóng khung giờ cũ trong cùng một transaction. | `02-design.md`, `03-database.md` |
| `BR-10` | Mọi thợ làm mọi gói | Mọi thợ có `is_active = true` đều có thể nhận mọi gói dịch vụ có `is_active = true`. | `03-database.md` |
