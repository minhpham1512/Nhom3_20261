-- Hỗ trợ EP01 - Xác thực, Quản lý tài khoản & Nhật ký thao tác (doc/swagger.yaml):
--  * tai_khoan.buoc_doi_mat_khau: bắt buộc đổi mật khẩu tạm ở lần đăng nhập kế tiếp (US03, US05)
--  * phien_dang_nhap: lưu phiên đăng nhập phía server (cookie bluemoon.sid, idle timeout 30 phút,
--    hỗ trợ hủy tức thời mọi phiên khi vô hiệu hóa / đổi vai trò / đặt lại mật khẩu)
--  * nhat_ky_thao_tac.ban_ghi_id: lưu ID bản ghi bị tác động (entityId trong AuditLog)

ALTER TABLE tai_khoan
    ADD COLUMN buoc_doi_mat_khau BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE phien_dang_nhap (
    id VARCHAR(128) PRIMARY KEY,
    tai_khoan_id INT NOT NULL REFERENCES tai_khoan(id) ON DELETE CASCADE,
    het_han_luc TIMESTAMPTZ NOT NULL,
    ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_phien_dang_nhap_tai_khoan ON phien_dang_nhap (tai_khoan_id);
CREATE INDEX idx_phien_dang_nhap_het_han ON phien_dang_nhap (het_han_luc);

ALTER TABLE nhat_ky_thao_tac
    ADD COLUMN ban_ghi_id INT;

CREATE INDEX idx_nhat_ky_thoi_gian ON nhat_ky_thao_tac (thoi_gian DESC);
