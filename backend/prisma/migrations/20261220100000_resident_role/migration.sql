-- Vai trò Cư dân (người thuê, chủ hộ): chỉ xem thông tin và khoản phí của hộ mình.
--  * tai_khoan.ho_gia_dinh_id: hộ mà tài khoản CU_DAN được xem; NULL với tài khoản nhân viên
--    (backend bắt buộc có giá trị khi và chỉ khi vai trò là CU_DAN)

INSERT INTO vai_tro (ten_vai_tro, mo_ta) VALUES ('CU_DAN', 'Cư dân / người thuê nhà');

ALTER TABLE tai_khoan ADD COLUMN ho_gia_dinh_id INT REFERENCES ho_gia_dinh(id);

CREATE INDEX idx_tai_khoan_ho ON tai_khoan (ho_gia_dinh_id);
