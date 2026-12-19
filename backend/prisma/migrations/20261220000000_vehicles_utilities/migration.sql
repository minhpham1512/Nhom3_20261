-- NV5 - Gửi xe & thu hộ điện, nước, internet (US27–US30):
--  * khoan_thu.cach_tinh: cách tính số tiền phải nộp của khoản thu bắt buộc
--      THEO_DIEN_TICH = đơn giá × diện tích căn (như cũ)
--      THEO_SO_XE     = đơn giá × số xe cùng loai_xe gửi trong kỳ (US27, US29)
--      NHAP_TAY       = kế toán nhập số tiền từng hộ (điện, nước, internet - US30)
--  * khoan_thu.loai_xe: chỉ có khi cach_tinh = THEO_SO_XE
--  * phuong_tien: xe đăng ký gửi của hộ; hủy gửi chỉ ghi ngay_huy, không xóa (US28)
--  * phi_phai_nop.so_luong: số xe tính phí ở kỳ đó (snapshot như don_gia, dien_tich)

ALTER TABLE khoan_thu
    ADD COLUMN cach_tinh VARCHAR(20) NOT NULL DEFAULT 'THEO_DIEN_TICH'
        CHECK (cach_tinh IN ('THEO_DIEN_TICH', 'THEO_SO_XE', 'NHAP_TAY')),
    ADD COLUMN loai_xe VARCHAR(20)
        CHECK (loai_xe IN ('XE_MAY', 'O_TO', 'XE_DAP')),
    ADD CONSTRAINT chk_khoan_thu_loai_xe
        CHECK ((cach_tinh = 'THEO_SO_XE') = (loai_xe IS NOT NULL));

CREATE TABLE phuong_tien (
    id SERIAL PRIMARY KEY,
    ho_gia_dinh_id INT NOT NULL REFERENCES ho_gia_dinh(id),
    bien_so VARCHAR(20) NOT NULL
        CHECK (bien_so ~ '^[A-Z0-9]+$'),
    loai_xe VARCHAR(20) NOT NULL
        CHECK (loai_xe IN ('XE_MAY', 'O_TO', 'XE_DAP')),
    ngay_dang_ky DATE NOT NULL DEFAULT CURRENT_DATE,
    ngay_huy DATE,
    ghi_chu TEXT,
    ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT chk_phuong_tien_ngay CHECK (ngay_huy IS NULL OR ngay_huy >= ngay_dang_ky)
);

-- Một biển số chỉ được gửi ở một hộ tại một thời điểm (xe đã hủy gửi không tính)
CREATE UNIQUE INDEX uq_phuong_tien_bien_so_dang_gui ON phuong_tien (bien_so) WHERE ngay_huy IS NULL;
CREATE INDEX idx_phuong_tien_ho ON phuong_tien (ho_gia_dinh_id);

ALTER TABLE phi_phai_nop
    ADD COLUMN so_luong INT CHECK (so_luong IS NULL OR so_luong >= 0);
