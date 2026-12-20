# Tài Liệu Thiết Kế & Hướng Dẫn Cơ Sở Dữ Liệu (PostgreSQL)
**Dự án:** Phần mềm Quản lý Thu phí & Cư dân Chung cư BlueMoon (v1.0)

---

## 1. Tổng Quan Kiến Trúc CSDL
- **Hệ quản trị CSDL:** PostgreSQL (v18.6)
- **Extensions bắt buộc:** `unaccent`, `pg_trgm` (tìm kiếm tiếng Việt không dấu, tạo trong migration `0_init`); `pgcrypto` (băm mật khẩu trong `seed.sql`).
- **Công cụ:** Docker Compose (chạy PostgreSQL), Prisma 7.10.1 (migration + Prisma Client).
- **Thiết kế:** Đạt chuẩn 3NF, gồm **13 bảng (v1.0)**. Các bảng v2.0 (phương tiện, thu hộ) chưa nằm trong schema này.

### Quy ước chung
- **Tiền:** mọi cột tiền là `BIGINT`, đơn vị **đồng** (`NFR-007`). Khi tính phí theo m² phải làm tròn về số nguyên trước khi lưu.
- **Thời điểm:** dùng `TIMESTAMPTZ` (có múi giờ).
- **Trạng thái / loại:** mọi cột `trang_thai`, `loai_*` đều có `NOT NULL` + `CHECK` giới hạn giá trị hợp lệ (xem mục 2).
- **Không xóa cứng dữ liệu nghiệp vụ:** phiếu thu chỉ được hủy mềm; khóa ngoại không dùng `ON DELETE CASCADE`.

---

## 2. Phân Nhóm Các Bảng Dữ Liệu

### Quản trị & Bảo mật (`EP01`)
- `vai_tro`: Danh sách vai trò (`ADMIN`, `KE_TOAN`, `CAN_BO_CU_DAN`, `TRUONG_BQT`, `CU_DAN`).
- `tai_khoan`: Tài khoản thành viên BQT và cư dân, bắt buộc có vai trò. `ho_gia_dinh_id` là hộ mà tài khoản `CU_DAN` được xem, để trống với nhân viên. Mật khẩu lưu dạng `bcrypt` hash (`NFR-002`).
  - `trang_thai`: `ACTIVE` | `INACTIVE` (Admin bật/tắt tài khoản).
  - Khóa tạm khi sai mật khẩu (`US02`) do `so_lan_sai_mat_khau` và `khoa_den_thoi_gian` quyết định, không dùng trạng thái riêng.
- `nhat_ky_thao_tac`: Audit Log lưu lại mọi hành vi `INSERT/UPDATE/DELETE` dưới dạng `JSONB` (`US06`, `NFR-005`). `tai_khoan_id` để trống với thao tác do hệ thống tự chạy.

### Hộ Gia Đình & Nhân Khẩu (`EP02`)
- `can_ho`: Thông tin căn hộ, diện tích m² (căn cứ tính phí dịch vụ & phí quản lý).
- `ho_gia_dinh`: Quản lý hộ khẩu theo căn hộ, `ma_ho_khau` bắt buộc và duy nhất.
  - `trang_thai`: `DANG_O` | `DA_CHUYEN_DI`.
  - Mỗi căn hộ có tối đa 1 hộ `DANG_O` (partial unique index `uq_ho_gia_dinh_can_ho_dang_o`); các hộ đã chuyển đi được giữ lại làm lịch sử.
- `nhan_khau`: Cư dân trong hộ. Số CCCD duy nhất (trẻ em dưới 14 tuổi có thể NULL).
  - `trang_thai`: `THUONG_TRU` | `TAM_TRU` | `TAM_VANG` | `DA_CHUYEN_DI` | `DA_QUA_DOI` (sau biến động `QUA_DOI`).
  - Mỗi hộ có **tối đa** 1 chủ hộ (partial unique index `uq_nhan_khau_chu_ho`). Việc hộ phải có chủ hộ do backend kiểm tra. Khi đổi chủ hộ: bỏ cờ chủ hộ cũ trước, đặt cờ chủ hộ mới sau, trong cùng một transaction.
- `bien_dong_nhan_khau`: Lịch sử biến động, không xóa cứng (`US10`).
  - `loai_bien_dong`: `SINH_MOI` | `CHUYEN_DEN` | `CHUYEN_DI` | `QUA_DOI` | `DOI_CHU_HO`.
  - `chu_ho_moi_id`: chủ hộ mới khi chủ hộ chuyển đi, qua đời hoặc đổi chủ hộ. `ngay_tao`: thời điểm ghi nhận.
- `tam_tru_tam_vang`: Quản lý tạm trú, tạm vắng tuân thủ Luật Cư trú 2020 (`US11`).
  - `loai_khai_bao`: `TAM_TRU` | `TAM_VANG`.
  - Nhân khẩu có bản ghi `TAM_VANG` còn hiệu lực hôm nay mang trạng thái `TAM_VANG`, hết hiệu lực thì trở lại `THUONG_TRU` (backend đồng bộ mỗi khi đọc nhân khẩu). Người tạm trú chưa có hồ sơ được tạo thành nhân khẩu `TAM_TRU`.

### Khoản Thu & Thu Phí (`EP03`, `EP04`, `EP05`)
- `khoan_thu`: Danh mục khoản thu (`US14`, `US16`).
  - `loai_khoan_thu`: `BAT_BUOC` (đơn giá × m²) | `TU_NGUYEN`.
  - `trang_thai`: `HOAT_DONG` | `NGUNG_AP_DUNG`.
- `dot_dong_gop`: Đợt vận động tự nguyện (Vì người nghèo, Biển đảo...) (`US15`).
- `phi_phai_nop`: Danh sách phí phải nộp từng hộ theo kỳ (`US17`, `US21`).
  - `ky_thu`: chuỗi `YYYY-MM`, tháng `01`–`12` (CHECK `chk_ky_thu_dinh_dang`). Mỗi hộ chỉ có 1 dòng phí cho mỗi khoản thu trong mỗi kỳ.
  - `trang_thai`: `CHUA_NOP` | `NOP_THIEU` | `DA_NOP`.
  - `don_gia`, `dien_tich`: đơn giá và diện tích **tại thời điểm lập** (snapshot); đổi giá hoặc sửa diện tích sau này không làm sai số tiền các kỳ cũ. Khoản nhập tay (điện, nước, internet) không có đơn giá nên `don_gia` = 0. `han_nop`: hạn nộp (có thể NULL).
  - `so_tien_da_nop` luôn trong khoảng `0..so_tien_phai_nop` (CHECK `chk_phi_da_nop_hop_le`).
- `phieu_thu`: Ghi nhận thu tiền, in phiếu thu (`US18`, `US19`, `US20`, `US22`).
  - `trang_thai`: `HOP_LE` | `DA_HUY`. Phiếu thu **không bao giờ bị xóa**, chỉ hủy mềm; phiếu `DA_HUY` bắt buộc có `ly_do_huy`.
  - `so_phieu` dạng `PT-YYYYMM-NNNN`, số thứ tự lấy từ sequence `phieu_thu_so_seq`. `so_lan_in`: lần in đầu là bản gốc, các lần sau là "Bản sao". `ngay_huy`, `ghi_chu`.
- `chi_tiet_phieu_thu`: Các dòng tiền của một phiếu thu; hỗ trợ nộp thiếu.
  - Luôn thuộc một phiếu thu (`phieu_thu_id` NOT NULL).
  - Mỗi dòng trả cho **đúng một** nguồn: hoặc `phi_phai_nop_id` (phí bắt buộc), hoặc `dot_dong_gop_id` (đóng góp tự nguyện).
  - Một khoản đóng góp tự nguyện (`/api/contributions`) = một `phieu_thu` (số phiếu `PD-...`) có một dòng `dot_dong_gop_id`. API phiếu thu phí (`/api/receipts`) chỉ trả phiếu có dòng `phi_phai_nop_id`.

---

## 3. Khởi Tạo CSDL Máy Local
Xem các bước cài đặt trong [README.md](./README.md#cài-đặt-csdl-lần-đầu). Tóm tắt:
`cp .env.example .env` → `npm run db:up` → `npm install` → `npm run db:deploy` → `npm run db:seed` (tất cả trong `backend/`).

| File | Vai trò |
|---|---|
| `docker-compose.yml` | PostgreSQL 18, cổng 5433, dữ liệu lưu trong volume `pgdata` |
| `backend/prisma/migrations/*/migration.sql` | **Nguồn sự thật** của cấu trúc CSDL, chạy theo thứ tự |
| `backend/prisma/schema.prisma` | Mô tả lại CSDL để sinh Prisma Client (không đầy đủ, xem mục 4) |
| `backend/prisma/seed.sql` | Dữ liệu mẫu, chỉ dùng cho máy dev |

### Dữ liệu mẫu
- Tài khoản Admin: `admin` / `Admin@123`. Chỉ dùng cho môi trường phát triển, **đổi mật khẩu** sau lần đăng nhập đầu tiên.
- Mỗi vai trò còn lại một tài khoản, mật khẩu `Demo@123`: `ketoan`, `canbo`, `truongbqt`, `cudan` (xem hộ `HK-12A05`).
- 16 căn hộ, 17 hộ (một hộ đã chuyển đi), 39 nhân khẩu, 26 xe; có tạm trú, tạm vắng, biến động nhân khẩu.
- 7 khoản thu bắt buộc theo cả 3 cách tính: phí dịch vụ, phí quản lý (diện tích); gửi xe máy, ô tô (số xe); điện, nước, internet (nhập tay).
- 3 kỳ trước tháng chạy seed đã lập và thu tiền, có hộ nộp đủ, nộp thiếu, chưa nộp và một phiếu đã hủy. **Tháng hiện tại chưa lập** để thử chức năng lập danh sách phải nộp.
- 2 đợt đóng góp: một đợt đã kết thúc, một đợt đang nhận.
- Toàn bộ họ tên, biển số và số CCCD là hư cấu.

### Tìm kiếm tiếng Việt không dấu
Index `idx_nhan_khau_ho_ten_trgm` hỗ trợ tìm tên không phân biệt dấu:
```sql
SELECT * FROM nhan_khau
WHERE public.immutable_unaccent(ho_ten) ILIKE '%' || public.immutable_unaccent('tuan') || '%';
```

---

## 4. Thay Đổi Cấu Trúc CSDL

### Những thứ có trong CSDL nhưng KHÔNG có trong `schema.prisma`
Prisma không biểu diễn được các đối tượng sau, nên chúng chỉ tồn tại trong file migration SQL:
- Toàn bộ **CHECK** (giá trị `trang_thai`/`loai_*`, số tiền > 0, định dạng `ky_thu`, `chk_chi_tiet_mot_nguon`…).
- Index trên biểu thức `idx_nhan_khau_ho_ten_trgm`, function `immutable_unaccent`, các extension.

Prisma **bỏ qua** chúng (không xóa), nhưng cũng **không tự sinh** chúng cho thay đổi mới.

### Quy trình
1. Sửa `backend/prisma/schema.prisma`.
2. `npm run db:migrate -- --name ten_thay_doi --create-only` → mở file `migration.sql` vừa sinh ra và kiểm tra:
   - Không có `DROP` ngoài ý muốn.
   - Thêm bằng tay CHECK / index đặc biệt nếu cần.
3. `npm run db:migrate` để áp dụng, rồi `npm run db:generate`.
4. Commit cả thư mục migration mới lẫn `schema.prisma`.

**Không bao giờ sửa** migration đã commit. Prisma lưu checksum từng file trong bảng `_prisma_migrations` và sẽ báo lỗi. Muốn đổi thì tạo migration mới.

### Lưu ý khi dùng Prisma Client
- `HoGiaDinh.canHoId` và `NhanKhau.hoGiaDinhId` là **partial unique** (preview feature `partialIndexes`). Khi `findUnique` theo hai cột này **phải** kèm điều kiện của index:
  `findUnique({ where: { canHoId, trangThai: 'DANG_O' } })`, `findUnique({ where: { hoGiaDinhId, isChuHo: true } })`.
  Nếu thiếu, kết quả có thể là hộ đã chuyển đi hoặc một nhân khẩu bất kỳ.
- Cột tiền (`BIGINT`) trả về kiểu `BigInt` trong JavaScript, `JSON.stringify` không xử lý được kiểu này (sẽ có hướng dẫn riêng).
