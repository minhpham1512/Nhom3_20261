-- Hỗ trợ EP04 - Lập danh sách phải nộp & Thu phí (doc/swagger.yaml, US17, US18, US20, US22):
--  * phi_phai_nop: lưu lại đơn giá và diện tích tại thời điểm lập (snapshot), để sau này đổi đơn giá
--    hoặc sửa diện tích căn hộ cũng không làm sai số tiền của các kỳ đã lập; thêm hạn nộp.
--  * phieu_thu: ghi chú, thời điểm hủy, số lần in (lần đầu là bản gốc, các lần sau là "Bản sao").
--  * Sequence sinh số phiếu thu duy nhất, an toàn khi nhiều người thu tiền cùng lúc.

ALTER TABLE phi_phai_nop
    ADD COLUMN don_gia BIGINT NOT NULL DEFAULT 0 CHECK (don_gia >= 0),
    ADD COLUMN dien_tich DECIMAL(8, 2) NOT NULL DEFAULT 0 CHECK (dien_tich >= 0),
    ADD COLUMN han_nop DATE,
    ADD COLUMN ngay_tao TIMESTAMPTZ NOT NULL DEFAULT now();

-- Số tiền đã nộp không âm và không vượt số phải nộp
ALTER TABLE phi_phai_nop
    ADD CONSTRAINT chk_phi_da_nop_hop_le CHECK (so_tien_da_nop >= 0 AND so_tien_da_nop <= so_tien_phai_nop);

ALTER TABLE phieu_thu
    ADD COLUMN ghi_chu TEXT,
    ADD COLUMN ngay_huy TIMESTAMPTZ,
    ADD COLUMN so_lan_in INT NOT NULL DEFAULT 0 CHECK (so_lan_in >= 0);

CREATE SEQUENCE phieu_thu_so_seq START 1;

CREATE INDEX idx_phi_phai_nop_ho ON phi_phai_nop (ho_gia_dinh_id, ky_thu);
CREATE INDEX idx_chi_tiet_phieu_thu_phieu ON chi_tiet_phieu_thu (phieu_thu_id);
CREATE INDEX idx_chi_tiet_phieu_thu_phi ON chi_tiet_phieu_thu (phi_phai_nop_id);
