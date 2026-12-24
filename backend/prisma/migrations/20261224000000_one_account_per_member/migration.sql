-- Mỗi nhân khẩu có tối đa 1 tài khoản cư dân (CU_DAN):
--  * uq_tai_khoan_nhan_khau: tai_khoan.nhan_khau_id duy nhất khi có giá trị (tài khoản nhân viên để NULL).
--
-- Dữ liệu cũ: migration 20261222000000 gắn tài khoản theo họ tên nên có thể có nhiều tài khoản trỏ cùng
-- một nhân khẩu. Giữ tài khoản tạo sớm nhất (id nhỏ nhất); các tài khoản còn lại được gỡ liên kết
-- nhân khẩu và vô hiệu hóa để Admin gắn lại đúng người.

WITH trung AS (
    SELECT id,
           ROW_NUMBER() OVER (PARTITION BY nhan_khau_id ORDER BY id) AS thu_tu
    FROM tai_khoan
    WHERE nhan_khau_id IS NOT NULL
)
UPDATE tai_khoan tk
SET nhan_khau_id = NULL,
    trang_thai = 'INACTIVE'
FROM trung
WHERE tk.id = trung.id
  AND trung.thu_tu > 1;

-- Phiên đăng nhập của các tài khoản vừa bị vô hiệu hóa ở trên không còn hiệu lực
DELETE FROM phien_dang_nhap pd
USING tai_khoan tk
WHERE pd.tai_khoan_id = tk.id
  AND tk.trang_thai = 'INACTIVE';

DROP INDEX idx_tai_khoan_nhan_khau;

CREATE UNIQUE INDEX uq_tai_khoan_nhan_khau
    ON tai_khoan (nhan_khau_id)
    WHERE nhan_khau_id IS NOT NULL;
