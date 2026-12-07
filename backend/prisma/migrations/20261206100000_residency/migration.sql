-- Hỗ trợ US10 (biến động nhân khẩu) và US11 (tạm trú, tạm vắng) theo doc/swagger.yaml:
--  * bien_dong_nhan_khau.chu_ho_moi_id: chủ hộ mới khi chủ hộ chuyển đi, qua đời hoặc đổi chủ hộ (newHeadMemberId)
--  * ngay_tao: thời điểm ghi nhận (createdAt), khác với ngày xảy ra biến động / ngày bắt đầu tạm trú

ALTER TABLE bien_dong_nhan_khau
    ADD COLUMN chu_ho_moi_id INT REFERENCES nhan_khau(id),
    ADD COLUMN ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE tam_tru_tam_vang
    ADD COLUMN ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX idx_bien_dong_nhan_khau ON bien_dong_nhan_khau (nhan_khau_id, ngay_bien_dong);
CREATE INDEX idx_tam_tru_tam_vang_nhan_khau ON tam_tru_tam_vang (nhan_khau_id, tu_ngay);
