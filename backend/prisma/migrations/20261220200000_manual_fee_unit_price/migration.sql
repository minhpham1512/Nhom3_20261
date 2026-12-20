-- Khoản nhập tay (điện, nước, internet) không có đơn giá: trước đây don_gia bị ghi bằng số tiền đã nhập.
-- Số tiền phải nộp nằm ở so_tien_phai_nop và không thay đổi.
UPDATE phi_phai_nop p
SET don_gia = 0
FROM khoan_thu k
WHERE k.id = p.khoan_thu_id AND k.cach_tinh = 'NHAP_TAY' AND p.don_gia <> 0;
