-- Liên kết tài khoản cư dân (CU_DAN) với nhân khẩu thật trong hộ gia đình:
--  * tai_khoan.nhan_khau_id: nhân khẩu mà tài khoản CU_DAN đại diện; NULL với tài khoản nhân viên.
--    Backend bắt buộc nhân khẩu phải thuộc đúng ho_gia_dinh_id và đang cư trú, đồng thời lấy ho_ten theo nhân khẩu đó.

ALTER TABLE tai_khoan
    ADD COLUMN nhan_khau_id INT REFERENCES nhan_khau(id);

CREATE INDEX idx_tai_khoan_nhan_khau ON tai_khoan (nhan_khau_id);

-- Tự động gắn lại các tài khoản CU_DAN đã có sẵn nếu tìm thấy nhân khẩu trùng họ tên trong cùng hộ
UPDATE tai_khoan tk
SET nhan_khau_id = nk.id
FROM nhan_khau nk
WHERE tk.ho_gia_dinh_id IS NOT NULL
  AND tk.nhan_khau_id IS NULL
  AND nk.ho_gia_dinh_id = tk.ho_gia_dinh_id
  AND lower(trim(nk.ho_ten)) = lower(trim(tk.ho_ten));
