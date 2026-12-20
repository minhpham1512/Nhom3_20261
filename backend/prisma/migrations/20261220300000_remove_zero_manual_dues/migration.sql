-- Trước đây xóa trắng ô điện/nước/internet để lại khoản phải nộp 0 đồng với trạng thái DA_NOP.
-- Nay ô trống nghĩa là không có khoản phải nộp: xóa các dòng 0 đồng đó.
-- Giữ lại dòng từng có phiếu thu (đã hủy) vì chi_tiet_phieu_thu còn tham chiếu tới.
DELETE FROM phi_phai_nop p
USING khoan_thu k
WHERE k.id = p.khoan_thu_id
  AND k.cach_tinh = 'NHAP_TAY'
  AND p.so_tien_phai_nop = 0
  AND p.so_tien_da_nop = 0
  AND NOT EXISTS (SELECT 1 FROM chi_tiet_phieu_thu c WHERE c.phi_phai_nop_id = p.id);
