# Đầu việc 4 — Frontend 1 (FE-1): FE Foundation & Cụm Khách hàng (Người 4)

> Quay về [Tổng quan phân chia công việc](./README.md).

## 1. Vai trò & Phạm vi sở hữu

Bạn đảm nhiệm **khung nền tảng Frontend dùng chung** (mở khóa cho FE-2 ở Giai đoạn 0) và toàn bộ **trải nghiệm phía Khách hàng** (Public, Guest, Customer + trang Đăng nhập/Đăng ký chung cho cả 3 vai trò) theo Sitemap tại [02-design.md](../02-design.md#L293-L306).

**Thư mục & file sở hữu**:
- Entry & Shell: `client/index.html`, `client/vite.config.ts` (thêm proxy `/api` nếu cần), `client/src/main.tsx`, `client/src/App.tsx`, `client/src/router.tsx`.
- Hạ tầng FE dùng chung: `client/src/lib/**` (`api.ts`, `format.ts`, `guest-storage.ts`), `client/src/auth/**` (`AuthContext.tsx`, `ProtectedRoute.tsx`), `client/src/components/**` (UI primitives & layout dùng chung).
- Tính năng sở hữu: `client/src/features/auth/**`, `client/src/features/public/**`, `client/src/features/booking/**`, `client/src/features/customer/**`.

**Phụ thuộc đầu vào**:
- Từ **Người 1**: `@barbershop/shared` (Zod schemas, TypeScript types, `ERROR_CODES`, `GUEST_BOOKINGS_STORAGE_KEY`).
- Thống nhất sớm với **FE-2** ở Giai đoạn 0: thư viện router (vd: `react-router`) và công cụ styling (Tailwind CSS hoặc CSS Modules).

---

## 2. Giai đoạn 0 — Khung Frontend dùng chung (Hoàn thành trước để mở khóa FE-2)

- [ ] Khởi tạo `client/index.html`, `src/main.tsx`, cấu hình router và CSS.
- [ ] Viết `client/src/lib/api.ts`:
  - Fetch wrapper mặc định gửi `credentials: 'include'` và `Content-Type: application/json`.
  - Đọc chuẩn envelope `{ data }` / `{ error: { code, message, details } }`, ném lớp `ApiClientError(status, code, message, details)` để cả FE-1 và FE-2 xử lý lỗi nghiệp vụ theo `error.code` nhất quán.
- [ ] Viết `client/src/lib/format.ts`:
  - Định dạng tiền tệ VND (`100.000 đ`), định dạng ngày (`DD/MM/YYYY`, `YYYY-MM-DD`), giờ (`HH:mm`), nhãn thứ trong tuần tiếng Việt (`Thứ 2`..`Chủ nhật`) và nhãn trạng thái `BookingStatus`.
- [ ] Viết `client/src/auth/AuthContext.tsx` và `ProtectedRoute.tsx`:
  - Gọi `GET /api/v1/auth/me` khi khởi động app để khôi phục phiên.
  - Cung cấp `user`, `isLoading`, `login`, `register`, `logout`.
  - `ProtectedRoute` hỗ trợ `allowedRoles`: chưa đăng nhập chuyển về `/login`; sai role hiển thị thông báo hoặc chuyển về trang chính của role đó.
- [ ] Dựng bộ UI primitives gọn, thống nhất và responsive (`NFR-06`) trong `client/src/components/`:
  - `AppLayout` (thanh điều hướng tự đổi menu theo role: Guest/Customer, Barber, Admin), `BookingStatusBadge`, `ErrorBanner`, `ConfirmModal`, `LoadingSpinner`, `EmptyState`.
- [ ] Khai báo sẵn các route placeholder của `/barber/*` và `/admin/*` trong `src/router.tsx` để FE-2 cắm component vào không bị đụng file.

---

## 3. Chi tiết 6 nhóm màn hình phụ trách

### 3.1. Trang chủ `/` & Danh mục dịch vụ `/services` (`FR-01`, `FR-02`)
- [ ] Gọi `GET /api/v1/shop/info`, `GET /api/v1/services`, `GET /api/v1/barbers`.
- [ ] Hiển thị rõ giờ mở/đóng cửa, các ngày làm việc trong tuần, danh sách ngày nghỉ lễ sắp tới, và ghi chú rõ mô hình **thanh toán tại quán**.
- [ ] Thẻ gói dịch vụ hiển thị tên, mô tả ngắn (nếu có), giá (VND), thời lượng (phút) và nút **"Đặt ngay"** dẫn sang `/book?serviceId=...`.

### 3.2. Luồng Đặt lịch `/book` (`FR-03`, `FR-04`, `FR-05`, `NFR-06`)
- [ ] Tách riêng component tái sử dụng `AvailabilitySlotGrid` (dùng cho cả đặt mới ở `/book` và đổi lịch ở `/my-bookings`):
  - Nhận `(serviceId, barberId, date)` → gọi `GET /api/v1/availability`.
  - Hiển thị đầy đủ lưới khung giờ bước **15 phút** từ `open_time` đến trước `close_time` ([02-design.md](../02-design.md#L332-L336)).
  - Ô `AVAILABLE`: cho phép click/focus, thể hiện rõ trạng thái đang chọn.
  - Ô `UNAVAILABLE`: **đặt thuộc tính `disabled`**, màu trung tính, gắn nhãn trạng thái ngắn ("Bận" / "Ngoài ca" / "Đã qua giờ").
  - Khi `isShopOpen === false`: hiển thị thông báo đóng cửa kèm `holidayReason` (nếu có), không cho chọn giờ.
- [ ] Bước xác nhận thông tin liên hệ:
  - Nhập `customerName`, `phoneNumber`, `note` (tùy chọn); nếu đang đăng nhập Customer thì tự động điền sẵn tên và SĐT từ `AuthContext`.
  - Validate form trước khi gửi bằng schema từ `@barbershop/shared`.
- [ ] Xử lý kết quả `POST /api/v1/bookings`:
  - **Thành công (`201`)**: hiển thị màn hình xác nhận gồm `bookingCode`, tên gói/giá dự kiến/thời lượng, tên thợ, giờ hẹn. Nếu là **Guest**, tự lưu `{ bookingCode, phoneNumber, createdAt }` vào `localStorage` qua `guest-storage.ts` (khóa `barbershop_guest_bookings_v1`).
  - **Xung đột (`409 BOOKING_CONFLICT`)**: hiển thị thông báo khung giờ vừa bị người khác đặt và **tự động gọi lại `GET /api/v1/availability`** để làm mới lưới ngay lập tức (`NFR-01`).
  - **Tự trùng lịch (`409 CUSTOMER_OVERLAP`)**: hiển thị thông báo rõ ràng khách đã có lịch trùng giờ.

### 3.3. Lịch của tôi `/my-bookings` (`FR-05`, `FR-06`, `FR-07`, `FR-08`, `FR-10`)
- [ ] **Chế độ Guest (chưa đăng nhập)**:
  - Tự đọc danh sách `(bookingCode, phoneNumber)` từ `localStorage` và gọi `POST /api/v1/bookings/guest/lookup` để tải chi tiết mới nhất từ server (không hiển thị trạng thái cũ từ cache).
  - Cung cấp form **Tra cứu thủ công** nhập `Mã đặt lịch + SĐT` (phục vụ đổi trình duyệt/thiết bị); khi nhận `404 GUEST_VERIFICATION_FAILED` hiển thị thông báo chung không tìm thấy lịch khớp.
- [ ] **Chế độ Customer (đã đăng nhập)**:
  - Gọi `GET /api/v1/me/bookings` kèm bộ lọc trạng thái và khoảng ngày; có nút dẫn sang `/my-bookings/link` (hiện badge gợi ý nếu `localStorage` đang có lịch Guest chưa liên kết).
- [ ] **Tác vụ Hủy lịch & Đổi lịch** (dùng chung trải nghiệm cho cả Guest và Customer):
  - **Hủy lịch**: hiển thị nút Hủy khi `canCancel = true`, hỏi xác nhận qua `ConfirmModal`, gọi `POST /bookings/guest/cancel` hoặc `POST /me/bookings/:id/cancel` và làm mới danh sách.
  - **Đổi lịch**: mở modal/bước chọn thợ/ngày mới dùng lại `AvailabilitySlotGrid`, gọi `PATCH /bookings/guest/reschedule` hoặc `PATCH /me/bookings/:id/reschedule`; khi dính `409 BOOKING_CONFLICT` giữ nguyên lịch cũ và reload lưới chọn giờ.
  - **Quá hạn cutoff**: khi `status === 'CONFIRMED'` nhưng `canCancel/canReschedule === false` (hoặc server trả `409 CANCEL_CUTOFF_EXCEEDED`), vô hiệu hóa thao tác và hiển thị rõ hướng dẫn liên hệ trực tiếp quán/Admin.

### 3.4. Liên kết lịch Guest `/my-bookings/link` (`FR-11` — chỉ `CUSTOMER`)
- [ ] Đọc các cặp `{ bookingCode, phoneNumber }` còn trong `localStorage` để hiển thị danh sách gợi ý liên kết nhanh (1 click) bên cạnh form nhập thủ công.
- [ ] Gọi `POST /api/v1/me/bookings/link-guest`; nếu thành công thì **xóa cặp đó khỏi `localStorage`** và báo thành công; xử lý rõ lỗi `404 GUEST_VERIFICATION_FAILED` và `409 BOOKING_ALREADY_LINKED`.

### 3.5. Đăng nhập `/login` & Đăng ký `/register` (`FR-09`)
- [ ] Form đăng nhập (`phoneNumber`, `password`) dùng chung cho cả 3 vai trò; sau khi đăng nhập điều hướng tự động:
  - `ADMIN` → `/admin/bookings`
  - `BARBER` → `/barber/bookings`
  - `CUSTOMER` → `/my-bookings` (hoặc trang trước đó).
- [ ] Form đăng ký Customer (`name`, `phoneNumber`, `password`, nhập lại mật khẩu) validate bằng `@barbershop/shared`, hiển thị rõ `409 PHONE_ALREADY_EXISTS`.

---

## 4. Tiêu chí hoàn thành (DoD)

- Giao diện hiển thị tốt trên cả màn hình di động và máy tính (`NFR-06`), đặc biệt là lưới giờ 15 phút ở `/book`.
- Không lưu thông tin nhạy cảm vào URL query; Guest thao tác hoàn toàn qua JSON body và chỉ lưu bộ tối thiểu vào `localStorage` (`NFR-05`).
- `npm run typecheck && npm run build` trên `client/` không có lỗi TypeScript hay lint/build.
- Kiểm tra đầu-cuối đạt các luồng UI tương ứng `TC-01`..`TC-16`.
