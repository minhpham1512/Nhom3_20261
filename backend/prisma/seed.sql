-- DỮ LIỆU MẪU CHO MÔI TRƯỜNG PHÁT TRIỂN (chạy MỘT LẦN trên CSDL trống, sau khi đã migrate: npm run db:deploy)
-- Muốn nạp lại từ đầu: npm run db:reset (xóa sạch dữ liệu đang có).
-- Toàn bộ họ tên, biển số và số CCCD dưới đây là HƯ CẤU, chỉ dùng để thử nghiệm.
-- Không gắn cứng id: mọi khóa ngoại được tra qua mã nghiệp vụ (ma_can_ho, ma_ho_khau, ten_vai_tro).
--
-- Các kỳ thu tính theo ngày chạy seed: 3 kỳ trước tháng hiện tại đã lập và thu tiền,
-- tháng hiện tại CHƯA lập để còn thử chức năng "Lập danh sách phải nộp".

-- pgcrypto cung cấp crypt()/gen_salt() để băm mật khẩu bằng bcrypt ngay trong SQL
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA public;

BEGIN;

-- Ngày đầu của tháng cách tháng hiện tại n tháng (giờ Việt Nam): pg_temp.dau_ky(-1) = đầu tháng trước
CREATE FUNCTION pg_temp.dau_ky(n INT) RETURNS DATE LANGUAGE sql STABLE AS
$$ SELECT (date_trunc('month', now() AT TIME ZONE 'Asia/Ho_Chi_Minh') + make_interval(months => n))::DATE $$;

CREATE FUNCTION pg_temp.hom_nay() RETURNS DATE LANGUAGE sql STABLE AS
$$ SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::DATE $$;

-- Thời điểm theo giờ Việt Nam, không bao giờ ở tương lai
CREATE FUNCTION pg_temp.luc(ngay DATE, gio TIME) RETURNS TIMESTAMPTZ LANGUAGE sql STABLE AS
$$ SELECT LEAST((ngay + gio) AT TIME ZONE 'Asia/Ho_Chi_Minh', now()) $$;

-- 1. Tài khoản Admin mặc định (đăng nhập: admin / Admin@123 — ĐỔI MẬT KHẨU ngay sau lần đăng nhập đầu tiên)
-- gen_salt('bf', 10) tạo chuỗi bcrypt dạng $2a$10$..., bcryptjs ở backend so sánh được
INSERT INTO tai_khoan (ten_dang_nhap, mat_khau_hash, ho_ten, vai_tro_id)
VALUES (
    'admin',
    crypt('Admin@123', gen_salt('bf', 10)),
    'Quản trị viên hệ thống',
    (SELECT id FROM vai_tro WHERE ten_vai_tro = 'ADMIN')
);

-- 2. Căn hộ: mã căn = tầng (2 số) + vị trí trên tầng
INSERT INTO can_ho (ma_can_ho, dien_tich, tang, mo_ta)
VALUES
('12A05', 70.00, 12, 'Căn hộ chung cư tiêu chuẩn'),
('0301',  65.50,  3, NULL),
('0302',  72.35,  3, NULL),
('0405',  88.00,  4, 'Căn góc'),
('0502',  54.20,  5, NULL),
('0503',  70.00,  5, NULL),
('0604',  95.80,  6, 'Căn góc'),
('0701',  65.50,  7, NULL),
('0803',  72.35,  8, NULL),
('0906',  88.00,  9, 'Căn góc'),
('1002',  54.20, 10, NULL),
('1004', 105.00, 10, 'Căn 3 phòng ngủ'),
('1101',  65.50, 11, NULL),
('1403',  72.35, 14, NULL),
('1505', 120.60, 15, 'Căn thông tầng'),
('1606',  88.00, 16, 'Căn góc');

-- 3. Hộ gia đình. Căn 0803 có hai hộ: hộ cũ đã chuyển đi, hộ mới chuyển đến sau đó
INSERT INTO ho_gia_dinh (can_ho_id, ma_ho_khau, ngay_chuyen_den, trang_thai)
SELECT c.id, h.ma_ho_khau, h.ngay_chuyen_den, h.trang_thai
FROM (VALUES
    ('12A05', 'HK-12A05',  DATE '2020-03-01', 'DANG_O'),
    ('0301',  'HK-0301',   DATE '2020-03-15', 'DANG_O'),
    ('0302',  'HK-0302',   DATE '2020-04-02', 'DANG_O'),
    ('0405',  'HK-0405',   DATE '2020-05-20', 'DANG_O'),
    ('0502',  'HK-0502',   DATE '2021-01-10', 'DANG_O'),
    ('0503',  'HK-0503',   DATE '2021-06-05', 'DANG_O'),
    ('0604',  'HK-0604',   DATE '2020-03-28', 'DANG_O'),
    ('0701',  'HK-0701',   DATE '2022-08-14', 'DANG_O'),
    ('0803',  'HK-0803',   DATE '2021-02-01', 'DA_CHUYEN_DI'),
    ('0803',  'HK-0803-2', pg_temp.dau_ky(-2) + 4, 'DANG_O'),
    ('0906',  'HK-0906',   DATE '2020-07-07', 'DANG_O'),
    ('1002',  'HK-1002',   DATE '2023-03-18', 'DANG_O'),
    ('1004',  'HK-1004',   DATE '2020-09-09', 'DANG_O'),
    ('1101',  'HK-1101',   DATE '2021-11-25', 'DANG_O'),
    ('1403',  'HK-1403',   DATE '2022-04-30', 'DANG_O'),
    ('1505',  'HK-1505',   DATE '2020-12-12', 'DANG_O'),
    ('1606',  'HK-1606',   DATE '2023-10-01', 'DANG_O')
) AS h (ma_can_ho, ma_ho_khau, ngay_chuyen_den, trang_thai)
JOIN can_ho c ON c.ma_can_ho = h.ma_can_ho;

-- 4. Nhân khẩu
--    CCCD hư cấu: mã tỉnh 099 (không tồn tại) + mã giới tính/thế kỷ + 2 số cuối năm sinh + 6 số thứ tự
--    Người dưới 14 tuổi chưa có CCCD -> NULL
INSERT INTO nhan_khau (ho_gia_dinh_id, ho_ten, ngay_sinh, gioi_tinh, so_cccd, quan_he_chu_ho, is_chu_ho, trang_thai)
SELECT h.id, nk.ho_ten, nk.ngay_sinh, nk.gioi_tinh,
       CASE WHEN nk.ngay_sinh <= pg_temp.hom_nay() - INTERVAL '14 years' THEN
           '099'
           || (CASE WHEN nk.ngay_sinh >= DATE '2000-01-01' THEN 2 ELSE 0 END + CASE WHEN nk.gioi_tinh = 'Nữ' THEN 1 ELSE 0 END)
           || to_char(nk.ngay_sinh, 'YY') || lpad(nk.stt::TEXT, 6, '0')
       END,
       nk.quan_he, nk.quan_he = 'Chủ hộ',
       CASE WHEN h.trang_thai = 'DA_CHUYEN_DI' THEN 'DA_CHUYEN_DI' ELSE nk.trang_thai END
FROM (VALUES
    ( 1, 'HK-12A05',  'Đỗ Anh Tuấn',      DATE '1982-04-12', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    ( 2, 'HK-12A05',  'Ngô Thị Hạnh',     DATE '1985-09-23', 'Nữ',  'Vợ',     'THUONG_TRU'),
    ( 3, 'HK-12A05',  'Đỗ Minh Khôi',     DATE '2010-06-05', 'Nam', 'Con',    'THUONG_TRU'),
    ( 4, 'HK-12A05',  'Đỗ Ngọc An',       DATE '2018-11-30', 'Nữ',  'Con',    'THUONG_TRU'),
    ( 5, 'HK-0301',   'Trần Văn Bình',    DATE '1975-02-17', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    ( 6, 'HK-0301',   'Lê Thị Cúc',       DATE '1978-08-08', 'Nữ',  'Vợ',     'THUONG_TRU'),
    ( 7, 'HK-0301',   'Trần Quốc Huy',    DATE '2003-12-21', 'Nam', 'Con',    'TAM_VANG'),
    ( 8, 'HK-0302',   'Phạm Thu Hương',   DATE '1990-05-14', 'Nữ',  'Chủ hộ', 'THUONG_TRU'),
    ( 9, 'HK-0302',   'Phạm Gia Bảo',     DATE '2019-03-03', 'Nam', 'Con',    'THUONG_TRU'),
    (10, 'HK-0405',   'Vũ Đức Long',      DATE '1968-11-02', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (11, 'HK-0405',   'Hoàng Thị Mai',    DATE '1970-07-19', 'Nữ',  'Vợ',     'THUONG_TRU'),
    (12, 'HK-0405',   'Vũ Hoàng Nam',     DATE '1996-01-25', 'Nam', 'Con',    'THUONG_TRU'),
    (13, 'HK-0405',   'Vũ Khánh Linh',    DATE '2001-10-10', 'Nữ',  'Con',    'DA_CHUYEN_DI'),
    (14, 'HK-0502',   'Bùi Quang Minh',   DATE '1993-06-30', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (15, 'HK-0502',   'Đặng Thùy Trang',  DATE '1995-04-04', 'Nữ',  'Vợ',     'THUONG_TRU'),
    (16, 'HK-0502',   'Bùi Minh Anh',     pg_temp.dau_ky(-2) + 11, 'Nữ', 'Con', 'THUONG_TRU'),
    (17, 'HK-0503',   'Nguyễn Hữu Phước', DATE '1987-09-09', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (18, 'HK-0503',   'Nguyễn Tiến Đạt',  DATE '1999-02-28', 'Nam', 'Em',     'THUONG_TRU'),
    (19, 'HK-0604',   'Lý Thị Kim Oanh',  DATE '1960-12-01', 'Nữ',  'Chủ hộ', 'THUONG_TRU'),
    (20, 'HK-0604',   'Trịnh Quốc Toàn',  DATE '1985-03-22', 'Nam', 'Con',    'THUONG_TRU'),
    (21, 'HK-0701',   'Hồ Nhật Quang',    DATE '1991-07-07', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (22, 'HK-0701',   'Phan Thanh Tâm',   DATE '1998-05-16', 'Nữ',  'Khác',   'TAM_TRU'),
    (23, 'HK-0803',   'Dương Văn Khải',   DATE '1980-10-10', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (24, 'HK-0803',   'Tạ Thị Loan',      DATE '1983-01-31', 'Nữ',  'Vợ',     'THUONG_TRU'),
    (25, 'HK-0803-2', 'Mai Xuân Trường',  DATE '1989-08-24', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (26, 'HK-0803-2', 'Cao Thị Yến',      DATE '1992-12-15', 'Nữ',  'Vợ',     'THUONG_TRU'),
    (27, 'HK-0906',   'Đinh Trọng Nghĩa', DATE '1972-04-27', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (28, 'HK-0906',   'Đinh Bảo Châu',    DATE '2005-06-18', 'Nữ',  'Con',    'THUONG_TRU'),
    (29, 'HK-1002',   'Võ Thị Ngân',      DATE '1994-11-11', 'Nữ',  'Chủ hộ', 'THUONG_TRU'),
    (30, 'HK-1004',   'Lương Quốc Thịnh', DATE '1965-03-05', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (31, 'HK-1004',   'Nguyễn Thị Sen',   DATE '1967-09-29', 'Nữ',  'Vợ',     'THUONG_TRU'),
    (32, 'HK-1004',   'Lương Hải Đăng',   DATE '1994-02-14', 'Nam', 'Con',    'THUONG_TRU'),
    (33, 'HK-1101',   'Tô Minh Nhật',     DATE '1984-06-06', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (34, 'HK-1101',   'Tô Gia Hân',       DATE '2016-08-20', 'Nữ',  'Con',    'THUONG_TRU'),
    (35, 'HK-1403',   'Châu Ngọc Diệp',   DATE '1988-01-08', 'Nữ',  'Chủ hộ', 'THUONG_TRU'),
    (36, 'HK-1505',   'Quách Đình Phú',   DATE '1977-05-01', 'Nam', 'Chủ hộ', 'THUONG_TRU'),
    (37, 'HK-1505',   'Trương Mỹ Duyên',  DATE '1981-10-26', 'Nữ',  'Vợ',     'THUONG_TRU'),
    (38, 'HK-1505',   'Quách Bảo Ngọc',   DATE '2012-02-02', 'Nữ',  'Con',    'THUONG_TRU'),
    (39, 'HK-1606',   'Kiều Văn Thắng',   DATE '1992-09-17', 'Nam', 'Chủ hộ', 'THUONG_TRU')
) AS nk (stt, ma_ho_khau, ho_ten, ngay_sinh, gioi_tinh, quan_he, trang_thai)
JOIN ho_gia_dinh h ON h.ma_ho_khau = nk.ma_ho_khau
ORDER BY nk.stt;

-- 5. Mỗi vai trò còn lại một tài khoản, mật khẩu chung: Demo@123. Tài khoản cudan gắn với chủ hộ Đỗ Anh Tuấn (căn 12A05)
INSERT INTO tai_khoan (ten_dang_nhap, mat_khau_hash, ho_ten, vai_tro_id, ho_gia_dinh_id, nhan_khau_id)
SELECT tk.ten_dang_nhap, crypt('Demo@123', gen_salt('bf', 10)), tk.ho_ten, vt.id,
       (SELECT id FROM ho_gia_dinh WHERE ma_ho_khau = tk.ma_ho_khau),
       (SELECT nk.id FROM nhan_khau nk JOIN ho_gia_dinh h ON h.id = nk.ho_gia_dinh_id
        WHERE h.ma_ho_khau = tk.ma_ho_khau AND nk.ho_ten = tk.ho_ten)
FROM (VALUES
    ('ketoan',    'Nguyễn Thị Kế Toán', 'KE_TOAN',       NULL),
    ('canbo',     'Trần Văn Cán Bộ',    'CAN_BO_CU_DAN', NULL),
    ('truongbqt', 'Lê Văn Trưởng Ban',  'TRUONG_BQT',    NULL),
    ('cudan',     'Đỗ Anh Tuấn',        'CU_DAN',        'HK-12A05')
) AS tk (ten_dang_nhap, ho_ten, vai_tro, ma_ho_khau)
JOIN vai_tro vt ON vt.ten_vai_tro = tk.vai_tro;

-- 6. Biến động nhân khẩu và tạm trú, tạm vắng (khớp trạng thái nhân khẩu ở mục 4)
INSERT INTO bien_dong_nhan_khau (nhan_khau_id, loai_bien_dong, ngay_bien_dong, ghi_chu, nguoi_thuc_hien_id, ngay_tao)
SELECT nk.id, b.loai, b.ngay, b.ghi_chu, (SELECT id FROM tai_khoan WHERE ten_dang_nhap = 'canbo'), pg_temp.luc(b.ngay, '09:30')
FROM (VALUES
    ('Vũ Khánh Linh',   'CHUYEN_DI',  pg_temp.dau_ky(-3) + 9,  'Chuyển sang nhà riêng sau khi kết hôn'),
    ('Dương Văn Khải',  'CHUYEN_DI',  pg_temp.dau_ky(-3) + 26, 'Cả hộ chuyển đi'),
    ('Tạ Thị Loan',     'CHUYEN_DI',  pg_temp.dau_ky(-3) + 26, 'Cả hộ chuyển đi'),
    ('Mai Xuân Trường', 'CHUYEN_DEN', pg_temp.dau_ky(-2) + 4,  'Mua lại căn 0803'),
    ('Cao Thị Yến',     'CHUYEN_DEN', pg_temp.dau_ky(-2) + 4,  'Mua lại căn 0803'),
    ('Bùi Minh Anh',    'SINH_MOI',   pg_temp.dau_ky(-2) + 11, 'Mới sinh')
) AS b (ho_ten, loai, ngay, ghi_chu)
JOIN nhan_khau nk ON nk.ho_ten = b.ho_ten;

INSERT INTO tam_tru_tam_vang (nhan_khau_id, loai_khai_bao, tu_ngay, den_ngay, ly_do, dia_chi_lien_quan, ngay_tao)
SELECT nk.id, t.loai, t.tu_ngay, t.den_ngay, t.ly_do, t.dia_chi, pg_temp.luc(t.tu_ngay, '10:15')
FROM (VALUES
    ('Trần Quốc Huy',  'TAM_VANG', pg_temp.dau_ky(-2), pg_temp.dau_ky(6), 'Đi học xa nhà',         'Ký túc xá, Đà Nẵng'),
    ('Phan Thanh Tâm', 'TAM_TRU',  pg_temp.dau_ky(-1), pg_temp.dau_ky(5), 'Thuê phòng để đi làm', 'Thanh Hóa')
) AS t (ho_ten, loai, tu_ngay, den_ngay, ly_do, dia_chi)
JOIN nhan_khau nk ON nk.ho_ten = t.ho_ten;

-- 7. Xe gửi. Hộ 0302 đã hủy một xe máy; hộ cũ căn 0803 hủy xe khi chuyển đi
INSERT INTO phuong_tien (ho_gia_dinh_id, bien_so, loai_xe, ngay_dang_ky, ngay_huy, ghi_chu)
SELECT h.id, x.bien_so, x.loai_xe, x.ngay_dang_ky, x.ngay_huy, x.ghi_chu
FROM (VALUES
    ('HK-12A05',  '30A12345',  'O_TO',   DATE '2026-01-05', NULL::DATE, NULL),
    ('HK-12A05',  '29B112345', 'XE_MAY', DATE '2026-01-05', NULL, NULL),
    ('HK-12A05',  '29B167890', 'XE_MAY', DATE '2026-01-05', NULL, NULL),
    ('HK-0301',   '29C123456', 'XE_MAY', DATE '2026-01-06', NULL, NULL),
    ('HK-0301',   '29C198765', 'XE_MAY', DATE '2026-01-06', NULL, 'Xe của con'),
    ('HK-0302',   '29D155555', 'XE_MAY', DATE '2026-01-08', NULL, NULL),
    ('HK-0302',   '29D144444', 'XE_MAY', DATE '2026-01-08', pg_temp.dau_ky(-2) + 19, 'Đã bán xe'),
    ('HK-0405',   '30E54321',  'O_TO',   DATE '2026-01-10', NULL, NULL),
    ('HK-0405',   '30E67890',  'O_TO',   DATE '2026-02-01', NULL, 'Xe thứ hai'),
    ('HK-0405',   '29E122222', 'XE_MAY', DATE '2026-01-10', NULL, NULL),
    ('HK-0502',   '29F133333', 'XE_MAY', DATE '2026-01-12', NULL, NULL),
    ('HK-0503',   '29G177777', 'XE_MAY', DATE '2026-01-12', NULL, NULL),
    ('HK-0503',   '29G188888', 'XE_MAY', DATE '2026-01-12', NULL, NULL),
    ('HK-0604',   '30F24680',  'O_TO',   DATE '2026-01-15', NULL, NULL),
    ('HK-0701',   '29H111111', 'XE_MAY', DATE '2026-01-15', NULL, NULL),
    ('HK-0803',   '29K199999', 'XE_MAY', DATE '2026-01-16', pg_temp.dau_ky(-3) + 26, NULL),
    ('HK-0803-2', '30G13579',  'O_TO',   pg_temp.dau_ky(-2) + 4, NULL, NULL),
    ('HK-0906',   '29L166666', 'XE_MAY', DATE '2026-01-20', NULL, NULL),
    ('HK-1002',   '29M100001', 'XE_MAY', DATE '2026-01-20', NULL, NULL),
    ('HK-1002',   'XD0001',    'XE_DAP', DATE '2026-01-20', NULL, 'Xe đạp, mã thẻ tự đặt'),
    ('HK-1004',   '30H97531',  'O_TO',   DATE '2026-01-22', NULL, NULL),
    ('HK-1004',   '29N122333', 'XE_MAY', DATE '2026-01-22', NULL, NULL),
    ('HK-1101',   '29P144555', 'XE_MAY', DATE '2026-01-25', NULL, NULL),
    ('HK-1505',   '30K88888',  'O_TO',   DATE '2026-02-02', NULL, NULL),
    ('HK-1505',   '29S166777', 'XE_MAY', DATE '2026-02-02', NULL, NULL),
    ('HK-1606',   '29T188999', 'XE_MAY', DATE '2026-02-10', NULL, NULL)
) AS x (ma_ho_khau, bien_so, loai_xe, ngay_dang_ky, ngay_huy, ghi_chu)
JOIN ho_gia_dinh h ON h.ma_ho_khau = x.ma_ho_khau;

-- 8. Khoản thu bắt buộc theo cả 3 cách tính. don_gia là BIGINT, đơn vị đồng (NFR-007);
--    khoản nhập tay không có đơn giá (0)
INSERT INTO khoan_thu (ten_khoan_thu, loai_khoan_thu, phan_loai, cach_tinh, loai_xe, don_gia, don_vi_tinh, ngay_ap_dung)
VALUES
('Phí dịch vụ chung cư', 'BAT_BUOC', 'SERVICE_FEE', 'THEO_DIEN_TICH', NULL,     5000,    'VND/m2/thang', '2026-01-01'),
('Phí quản lý BlueMoon', 'BAT_BUOC', 'OTHER',       'THEO_DIEN_TICH', NULL,     7000,    'VND/m2/thang', '2026-01-01'),
('Phí gửi xe máy',       'BAT_BUOC', 'OTHER',       'THEO_SO_XE',     'XE_MAY', 100000,  'VND/xe/thang', '2026-01-01'),
('Phí gửi ô tô',         'BAT_BUOC', 'OTHER',       'THEO_SO_XE',     'O_TO',   1200000, 'VND/xe/thang', '2026-01-01'),
('Tiền điện',            'BAT_BUOC', 'OTHER',       'NHAP_TAY',       NULL,     0,       'VND/ho/thang', '2026-01-01'),
('Tiền nước',            'BAT_BUOC', 'OTHER',       'NHAP_TAY',       NULL,     0,       'VND/ho/thang', '2026-01-01'),
('Internet',             'BAT_BUOC', 'OTHER',       'NHAP_TAY',       NULL,     0,       'VND/ho/thang', '2026-01-01');

-- 9. Mốc đơn giá: lập danh sách phải nộp đọc giá từ lich_su_don_gia,
--    thiếu mốc giá thì khoản thu không được tính ở kỳ nào
INSERT INTO lich_su_don_gia (khoan_thu_id, don_gia, ngay_hieu_luc, nguoi_tao_id)
SELECT id, don_gia, ngay_ap_dung, (SELECT id FROM tai_khoan WHERE ten_dang_nhap = 'ketoan')
FROM khoan_thu WHERE loai_khoan_thu = 'BAT_BUOC';

-- Gửi xe máy: 100.000 đ, từ kỳ trước tăng lên 120.000 đ (khoan_thu giữ giá đang áp dụng)
INSERT INTO lich_su_don_gia (khoan_thu_id, don_gia, ngay_hieu_luc, nguoi_tao_id)
SELECT id, 120000, pg_temp.dau_ky(-1), (SELECT id FROM tai_khoan WHERE ten_dang_nhap = 'ketoan')
FROM khoan_thu WHERE ten_khoan_thu = 'Phí gửi xe máy';

UPDATE khoan_thu SET don_gia = 120000, ngay_ap_dung = pg_temp.dau_ky(-1) WHERE ten_khoan_thu = 'Phí gửi xe máy';

-- 10. Khoản phải nộp của 3 kỳ trước, tính theo đúng quy tắc của backend (dues.service.ts):
--     hộ đã chuyển đến trước hoặc trong kỳ; đơn giá là mốc gần nhất không sau ngày đầu kỳ;
--     xe tính phí nếu gửi ít nhất một ngày trong kỳ. Hạn nộp ngày 15 hằng tháng
INSERT INTO phi_phai_nop (ho_gia_dinh_id, khoan_thu_id, ky_thu, so_tien_phai_nop, don_gia, dien_tich, so_luong, han_nop, ngay_tao)
SELECT h.id, kt.id, to_char(ky.dau, 'YYYY-MM'),
       CASE kt.cach_tinh
           WHEN 'THEO_DIEN_TICH' THEN round(gia.don_gia * c.dien_tich)
           WHEN 'THEO_SO_XE' THEN gia.don_gia * xe.so_luong
           ELSE tay.so_tien
       END,
       CASE WHEN kt.cach_tinh = 'NHAP_TAY' THEN 0 ELSE gia.don_gia END,
       CASE WHEN kt.cach_tinh = 'THEO_DIEN_TICH' THEN c.dien_tich ELSE 0 END,
       CASE WHEN kt.cach_tinh = 'THEO_SO_XE' THEN xe.so_luong END,
       ky.dau + 14,
       pg_temp.luc(ky.dau, '08:00')
FROM (SELECT n, pg_temp.dau_ky(n) AS dau FROM generate_series(-3, -1) AS n) AS ky
CROSS JOIN khoan_thu kt
CROSS JOIN (SELECT *, row_number() OVER (ORDER BY id) AS stt FROM ho_gia_dinh) AS h
JOIN can_ho c ON c.id = h.can_ho_id
CROSS JOIN LATERAL (
    SELECT g.don_gia FROM lich_su_don_gia g
    WHERE g.khoan_thu_id = kt.id AND g.ngay_hieu_luc <= ky.dau
    ORDER BY g.ngay_hieu_luc DESC LIMIT 1
) AS gia
CROSS JOIN LATERAL (
    SELECT count(DISTINCT pt.bien_so)::INT AS so_luong FROM phuong_tien pt
    WHERE pt.ho_gia_dinh_id = h.id AND pt.loai_xe = kt.loai_xe
      AND pt.ngay_dang_ky < ky.dau + INTERVAL '1 month'
      AND (pt.ngay_huy IS NULL OR pt.ngay_huy >= ky.dau)
) AS xe
-- Số tiền điện, nước thay đổi theo hộ và theo kỳ; cứ 3 hộ thì có 1 hộ không dùng internet
CROSS JOIN LATERAL (
    SELECT CASE kt.ten_khoan_thu
        WHEN 'Tiền điện' THEN (350 + (h.stt * 137 + (ky.n + 3) * 59) % 650) * 1000
        WHEN 'Tiền nước' THEN (60 + (h.stt * 41 + (ky.n + 3) * 23) % 140) * 1000
        WHEN 'Internet'  THEN CASE WHEN h.stt % 3 = 0 THEN 0 ELSE 220000 END
    END AS so_tien
) AS tay
WHERE kt.loai_khoan_thu = 'BAT_BUOC'
  AND h.ngay_chuyen_den < ky.dau + INTERVAL '1 month'
  -- Hộ đã chuyển đi trong kỳ đầu tiên nên chỉ phải nộp kỳ đó
  AND (h.trang_thai = 'DANG_O' OR ky.n = -3)
  AND (kt.cach_tinh <> 'THEO_SO_XE' OR xe.so_luong > 0)
  AND (kt.cach_tinh <> 'NHAP_TAY' OR tay.so_tien > 0)
ORDER BY ky.n, h.id, kt.id;

-- 11. Thu tiền. Mức nộp của từng hộ qua 3 kỳ (cũ -> mới):
--     DU = nộp đủ; THIEU = đủ phí dịch vụ, một nửa phí quản lý, còn lại chưa nộp; KHONG = chưa nộp; '-' = không ở
--     MUON = nộp đủ nhưng sang đầu tháng này mới nộp, để tháng hiện tại cũng có tiền thu
DO $$
DECLARE
    ke_toan INT := (SELECT id FROM tai_khoan WHERE ten_dang_nhap = 'ketoan');
    p RECORD;
    tong BIGINT;
    phieu INT;
    so TEXT;
BEGIN
    FOR p IN
        SELECT h.id AS ho, to_char(pg_temp.dau_ky(m.n), 'YYYY-MM') AS ky, m.muc,
               (SELECT ho_ten FROM nhan_khau WHERE ho_gia_dinh_id = h.id AND is_chu_ho) AS chu_ho,
               CASE WHEN m.muc = 'MUON'
                    THEN pg_temp.luc(pg_temp.dau_ky(0) + 2, make_time(9, h.id % 60, 0))
                    ELSE pg_temp.luc(pg_temp.dau_ky(m.n) + 4 + h.id * 7 % 11, make_time(8 + h.id % 9, h.id * 13 % 60, 0))
               END AS luc_thu
        FROM (VALUES
            ('HK-12A05',  ARRAY['DU',    'DU',    'THIEU']),
            ('HK-0301',   ARRAY['DU',    'DU',    'DU']),
            ('HK-0302',   ARRAY['DU',    'DU',    'MUON']),
            ('HK-0405',   ARRAY['DU',    'THIEU', 'KHONG']),
            ('HK-0502',   ARRAY['DU',    'DU',    'DU']),
            ('HK-0503',   ARRAY['DU',    'DU',    'KHONG']),
            ('HK-0604',   ARRAY['DU',    'DU',    'DU']),
            ('HK-0701',   ARRAY['THIEU', 'KHONG', 'KHONG']),
            ('HK-0803',   ARRAY['DU',    '-',     '-']),
            ('HK-0803-2', ARRAY['-',     'DU',    'THIEU']),
            ('HK-0906',   ARRAY['DU',    'DU',    'DU']),
            ('HK-1002',   ARRAY['DU',    'DU',    'MUON']),
            ('HK-1004',   ARRAY['DU',    'DU',    'DU']),
            ('HK-1101',   ARRAY['DU',    'DU',    'THIEU']),
            ('HK-1403',   ARRAY['DU',    'DU',    'DU']),
            ('HK-1505',   ARRAY['DU',    'KHONG', 'KHONG']),
            ('HK-1606',   ARRAY['DU',    'DU',    'DU'])
        ) AS ds (ma_ho_khau, muc_nop)
        JOIN ho_gia_dinh h ON h.ma_ho_khau = ds.ma_ho_khau
        CROSS JOIN LATERAL (SELECT i - 4 AS n, ds.muc_nop[i] AS muc FROM generate_series(1, 3) AS i) AS m
        WHERE m.muc IN ('DU', 'THIEU', 'MUON')
        ORDER BY luc_thu, h.id
    LOOP
        -- Số tiền nộp cho từng khoản của phiếu này
        UPDATE phi_phai_nop pn SET so_tien_da_nop = CASE
            WHEN p.muc <> 'THIEU' OR kt.ten_khoan_thu = 'Phí dịch vụ chung cư' THEN pn.so_tien_phai_nop
            WHEN kt.ten_khoan_thu = 'Phí quản lý BlueMoon' THEN pn.so_tien_phai_nop / 2000 * 1000
            ELSE 0
        END
        FROM khoan_thu kt
        WHERE kt.id = pn.khoan_thu_id AND pn.ho_gia_dinh_id = p.ho AND pn.ky_thu = p.ky;

        SELECT sum(so_tien_da_nop) INTO tong FROM phi_phai_nop WHERE ho_gia_dinh_id = p.ho AND ky_thu = p.ky;
        so := 'PT-' || to_char(p.luc_thu AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYYMM') || '-' || lpad(nextval('phieu_thu_so_seq')::TEXT, 4, '0');
        INSERT INTO phieu_thu (so_phieu, ho_gia_dinh_id, nguoi_nop_tien, tong_tien, ngay_thu, nguoi_thu_id, so_lan_in)
        VALUES (so, p.ho, p.chu_ho, tong, p.luc_thu, ke_toan, 1)
        RETURNING id INTO phieu;
        INSERT INTO chi_tiet_phieu_thu (phieu_thu_id, phi_phai_nop_id, so_tien)
        SELECT phieu, id, so_tien_da_nop FROM phi_phai_nop
        WHERE ho_gia_dinh_id = p.ho AND ky_thu = p.ky AND so_tien_da_nop > 0
        ORDER BY id;

        INSERT INTO nhat_ky_thao_tac (tai_khoan_id, hanh_dong, ten_bang, ban_ghi_id, du_lieu_moi, thoi_gian)
        VALUES (ke_toan, 'CREATE', 'phieu_thu', phieu,
                jsonb_build_object('receiptNumber', so, 'householdId', p.ho, 'totalAmount', tong), p.luc_thu);
    END LOOP;
END $$;

UPDATE phi_phai_nop SET trang_thai = CASE
    WHEN so_tien_da_nop >= so_tien_phai_nop THEN 'DA_NOP'
    WHEN so_tien_da_nop > 0 THEN 'NOP_THIEU'
    ELSE 'CHUA_NOP'
END;

-- 12. Một phiếu thu đã hủy: ghi nhầm cho căn 0503, tiền không tính vào khoản phải nộp
DO $$
DECLARE
    ke_toan INT := (SELECT id FROM tai_khoan WHERE ten_dang_nhap = 'ketoan');
    ho INT := (SELECT id FROM ho_gia_dinh WHERE ma_ho_khau = 'HK-0503');
    luc_thu TIMESTAMPTZ := pg_temp.luc(pg_temp.dau_ky(-1) + 9, '14:20');
    khoan RECORD;
    phieu INT;
    so TEXT := 'PT-' || to_char(pg_temp.dau_ky(-1), 'YYYYMM') || '-' || lpad(nextval('phieu_thu_so_seq')::TEXT, 4, '0');
BEGIN
    SELECT pn.id, pn.so_tien_phai_nop INTO khoan
    FROM phi_phai_nop pn JOIN khoan_thu kt ON kt.id = pn.khoan_thu_id
    WHERE pn.ho_gia_dinh_id = ho AND kt.ten_khoan_thu = 'Phí dịch vụ chung cư'
      AND pn.ky_thu = to_char(pg_temp.dau_ky(-1), 'YYYY-MM');

    INSERT INTO phieu_thu (so_phieu, ho_gia_dinh_id, nguoi_nop_tien, tong_tien, ngay_thu, nguoi_thu_id, trang_thai, ly_do_huy, ngay_huy)
    VALUES (so, ho, 'Nguyễn Hữu Phước', khoan.so_tien_phai_nop, luc_thu, ke_toan, 'DA_HUY', 'Ghi nhầm căn hộ', luc_thu + INTERVAL '25 minutes')
    RETURNING id INTO phieu;
    INSERT INTO chi_tiet_phieu_thu (phieu_thu_id, phi_phai_nop_id, so_tien) VALUES (phieu, khoan.id, khoan.so_tien_phai_nop);

    INSERT INTO nhat_ky_thao_tac (tai_khoan_id, hanh_dong, ten_bang, ban_ghi_id, du_lieu_cu, du_lieu_moi, thoi_gian)
    VALUES
    (ke_toan, 'CREATE', 'phieu_thu', phieu, NULL,
     jsonb_build_object('receiptNumber', so, 'householdId', ho, 'totalAmount', khoan.so_tien_phai_nop), luc_thu),
    (ke_toan, 'CANCEL', 'phieu_thu', phieu, '{"status": "HOP_LE"}',
     jsonb_build_object('status', 'DA_HUY', 'reason', 'Ghi nhầm căn hộ', 'receiptNumber', so), luc_thu + INTERVAL '25 minutes');
END $$;

-- 13. Đóng góp tự nguyện: một đợt đã kết thúc, một đợt đang nhận
INSERT INTO khoan_thu (ten_khoan_thu, loai_khoan_thu, don_gia, don_vi_tinh, ngay_ap_dung)
VALUES
('Khuyến học năm học mới',  'TU_NGUYEN', 0, 'VND', pg_temp.dau_ky(-3)),
('Chung tay vì người nghèo', 'TU_NGUYEN', 0, 'VND', pg_temp.hom_nay() - 14);

INSERT INTO dot_dong_gop (khoan_thu_id, ten_dot, ngay_bat_dau, ngay_ket_thuc, mo_ta)
VALUES
((SELECT id FROM khoan_thu WHERE ten_khoan_thu = 'Khuyến học năm học mới'),
 'Khuyến học năm học mới', pg_temp.dau_ky(-3), pg_temp.dau_ky(-2) - 1, 'Tặng quà học sinh giỏi trong tòa nhà'),
((SELECT id FROM khoan_thu WHERE ten_khoan_thu = 'Chung tay vì người nghèo'),
 'Chung tay vì người nghèo', pg_temp.hom_nay() - 14, pg_temp.hom_nay() + 30, 'Ủng hộ các hộ khó khăn trong phường');

DO $$
DECLARE
    ke_toan INT := (SELECT id FROM tai_khoan WHERE ten_dang_nhap = 'ketoan');
    d RECORD;
    phieu INT;
    luc_nhan TIMESTAMPTZ;
BEGIN
    FOR d IN
        SELECT h.id AS ho, dot.id AS dot, dot.ngay_bat_dau + g.sau_ngay AS ngay, g.so_tien,
               (SELECT ho_ten FROM nhan_khau WHERE ho_gia_dinh_id = h.id AND is_chu_ho) AS chu_ho
        FROM (VALUES
            ('HK-12A05', 'Khuyến học năm học mới',    5, 300000),
            ('HK-0405',  'Khuyến học năm học mới',    6, 500000),
            ('HK-1004',  'Khuyến học năm học mới',   10, 1000000),
            ('HK-1505',  'Khuyến học năm học mới',   12, 500000),
            ('HK-0301',  'Chung tay vì người nghèo',  1, 200000),
            ('HK-12A05', 'Chung tay vì người nghèo',  2, 200000),
            ('HK-0906',  'Chung tay vì người nghèo',  4, 500000),
            ('HK-1403',  'Chung tay vì người nghèo',  8, 300000)
        ) AS g (ma_ho_khau, ten_dot, sau_ngay, so_tien)
        JOIN ho_gia_dinh h ON h.ma_ho_khau = g.ma_ho_khau
        JOIN dot_dong_gop dot ON dot.ten_dot = g.ten_dot
        ORDER BY ngay
    LOOP
        luc_nhan := pg_temp.luc(d.ngay, '15:10');
        INSERT INTO phieu_thu (so_phieu, ho_gia_dinh_id, nguoi_nop_tien, tong_tien, ngay_thu, nguoi_thu_id)
        VALUES ('PD-' || to_char(d.ngay, 'YYYYMM') || '-' || lpad(nextval('phieu_thu_so_seq')::TEXT, 4, '0'),
                d.ho, d.chu_ho, d.so_tien, luc_nhan, ke_toan)
        RETURNING id INTO phieu;
        INSERT INTO chi_tiet_phieu_thu (phieu_thu_id, dot_dong_gop_id, so_tien) VALUES (phieu, d.dot, d.so_tien);
        INSERT INTO nhat_ky_thao_tac (tai_khoan_id, hanh_dong, ten_bang, ban_ghi_id, du_lieu_moi, thoi_gian)
        VALUES (ke_toan, 'CREATE', 'phieu_thu', phieu,
                jsonb_build_object('kind', 'CONTRIBUTION', 'campaignId', d.dot, 'householdId', d.ho, 'amount', d.so_tien), luc_nhan);
    END LOOP;
END $$;

-- 14. Nhật ký của các thao tác còn lại (nhật ký phiếu thu đã ghi cùng phiếu ở mục 11-13)
INSERT INTO nhat_ky_thao_tac (tai_khoan_id, hanh_dong, ten_bang, ban_ghi_id, du_lieu_cu, du_lieu_moi, thoi_gian)
-- Lập danh sách phải nộp
SELECT tk.id, 'CREATE', 'phi_phai_nop', NULL::INT, NULL::JSONB,
       jsonb_build_object('month', pn.ky_thu, 'dueDate', min(pn.han_nop), 'createdCount', count(*)), min(pn.ngay_tao)
FROM phi_phai_nop pn
JOIN khoan_thu k ON k.id = pn.khoan_thu_id AND k.cach_tinh <> 'NHAP_TAY'
JOIN tai_khoan tk ON tk.ten_dang_nhap = 'ketoan'
GROUP BY tk.id, pn.ky_thu
UNION ALL
-- Nhập tiền điện, nước, internet
SELECT tk.id, 'CREATE', 'phi_phai_nop', NULL, NULL,
       jsonb_build_object('month', pn.ky_thu, 'feeId', k.id, 'createdCount', count(*), 'updatedCount', 0, 'deletedCount', 0,
           'items', jsonb_agg(jsonb_build_object('householdId', pn.ho_gia_dinh_id, 'amount', pn.so_tien_phai_nop))),
       min(pn.ngay_tao) + make_interval(mins => 10 * k.id)
FROM phi_phai_nop pn
JOIN khoan_thu k ON k.id = pn.khoan_thu_id AND k.cach_tinh = 'NHAP_TAY'
JOIN tai_khoan tk ON tk.ten_dang_nhap = 'ketoan'
GROUP BY tk.id, k.id, pn.ky_thu
UNION ALL
-- Tăng giá gửi xe máy
SELECT tk.id, 'UPDATE', 'khoan_thu', k.id,
       jsonb_build_object('name', k.ten_khoan_thu, 'unitPrice', 100000, 'effectiveFrom', '2026-01-01'),
       jsonb_build_object('name', k.ten_khoan_thu, 'unitPrice', 120000, 'effectiveFrom', k.ngay_ap_dung),
       pg_temp.luc(pg_temp.dau_ky(-1) - 5, '16:40')
FROM khoan_thu k JOIN tai_khoan tk ON tk.ten_dang_nhap = 'ketoan'
WHERE k.ten_khoan_thu = 'Phí gửi xe máy'
UNION ALL
-- Xe đăng ký và hủy gửi trong 3 kỳ gần đây
SELECT tk.id, 'CREATE', 'phuong_tien', pt.id, NULL,
       jsonb_build_object('plateNumber', pt.bien_so, 'vehicleType', pt.loai_xe), pg_temp.luc(pt.ngay_dang_ky, '09:45')
FROM phuong_tien pt JOIN tai_khoan tk ON tk.ten_dang_nhap = 'canbo'
WHERE pt.ngay_dang_ky >= pg_temp.dau_ky(-3)
UNION ALL
SELECT tk.id, 'CANCEL', 'phuong_tien', pt.id,
       jsonb_build_object('plateNumber', pt.bien_so, 'vehicleType', pt.loai_xe, 'cancelledAt', NULL),
       jsonb_build_object('plateNumber', pt.bien_so, 'vehicleType', pt.loai_xe, 'cancelledAt', pt.ngay_huy),
       pg_temp.luc(pt.ngay_huy, '11:05')
FROM phuong_tien pt JOIN tai_khoan tk ON tk.ten_dang_nhap = 'canbo'
WHERE pt.ngay_huy IS NOT NULL
UNION ALL
-- Biến động nhân khẩu, tạm trú, tạm vắng
SELECT bd.nguoi_thuc_hien_id, 'CREATE', 'bien_dong_nhan_khau', bd.id, NULL,
       jsonb_build_object('memberId', bd.nhan_khau_id, 'eventType', bd.loai_bien_dong, 'eventDate', bd.ngay_bien_dong, 'note', bd.ghi_chu), bd.ngay_tao
FROM bien_dong_nhan_khau bd
UNION ALL
SELECT tk.id, 'CREATE', 'tam_tru_tam_vang', t.id, NULL,
       jsonb_build_object('type', t.loai_khai_bao, 'memberId', t.nhan_khau_id, 'startDate', t.tu_ngay, 'endDate', t.den_ngay), t.ngay_tao
FROM tam_tru_tam_vang t JOIN tai_khoan tk ON tk.ten_dang_nhap = 'canbo'
UNION ALL
-- Mở đợt đóng góp
SELECT tk.id, 'CREATE', 'dot_dong_gop', d.id, NULL,
       jsonb_build_object('name', d.ten_dot, 'startDate', d.ngay_bat_dau, 'endDate', d.ngay_ket_thuc), pg_temp.luc(d.ngay_bat_dau, '08:30')
FROM dot_dong_gop d JOIN tai_khoan tk ON tk.ten_dang_nhap = 'ketoan'
ORDER BY 7;

COMMIT;
