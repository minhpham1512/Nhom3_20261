// Cột của file mẫu nhập hộ và nhân khẩu (US13). Dùng chung cho bộ đọc file và script tạo file mẫu.

export const IMPORT_COLUMNS = {
  apartmentCode: "Mã căn hộ",
  areaM2: "Diện tích (m²)",
  moveInDate: "Ngày chuyển đến",
  fullName: "Họ tên",
  dateOfBirth: "Ngày sinh",
  gender: "Giới tính",
  identityNumber: "Số CCCD",
  relationshipToHead: "Quan hệ với chủ hộ",
} as const;

export type ImportColumn = keyof typeof IMPORT_COLUMNS;

/** Cột phải có trong hàng tiêu đề; Diện tích và Ngày chuyển đến chỉ bắt buộc giá trị ở dòng chủ hộ. */
export const REQUIRED_COLUMNS: ImportColumn[] = Object.keys(IMPORT_COLUMNS) as ImportColumn[];

/** Số dòng dữ liệu tối đa mỗi lần nhập. */
export const MAX_IMPORT_ROWS = 5000;

/** So khớp tiêu đề cột: bỏ dấu, chữ thường, bỏ khoảng trắng và ký tự đặc biệt ("Diện tích (m²)" → "dientichm2"). */
export const headerKey = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export const IMPORT_GUIDE = [
  "Mỗi dòng là một nhân khẩu. Chỉ trang tính đầu tiên (Dữ liệu) được đọc; giữ nguyên hàng tiêu đề.",
  'Căn hộ chưa có hộ đang ở: cần đúng một dòng có "Quan hệ với chủ hộ" là "Chủ hộ", kèm Diện tích và Ngày chuyển đến. Hệ thống tạo hộ mới từ dòng này.',
  "Căn hộ đã có hộ đang ở: các dòng (không phải chủ hộ) được thêm vào hộ đó; Diện tích và Ngày chuyển đến được bỏ qua.",
  "Ngày ghi dạng dd/mm/yyyy (ví dụ 05/03/1980) hoặc định dạng ngày của Excel.",
  'Giới tính: "Nam", "Nữ" hoặc "Khác".',
  "Số CCCD gồm 12 chữ số (hoặc CMND 9 chữ số); người từ 14 tuổi trở lên bắt buộc có. Cột CCCD đã định dạng văn bản để không mất số 0 ở đầu.",
  "Dòng thiếu trường bắt buộc, sai định dạng hoặc trùng CCCD (trong file hay trong hệ thống) bị bỏ qua và báo lại kèm số dòng.",
  `Tối đa ${MAX_IMPORT_ROWS} dòng mỗi lần nhập. Nên bấm "Kiểm tra file" trước khi nhập.`,
];
