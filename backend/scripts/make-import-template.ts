// Tạo file mẫu nhập hộ và nhân khẩu (US13) cho frontend tải về.
// Chạy: npm run gen:import-template  →  frontend/public/templates/mau-nhap-ho-nhan-khau.xlsx
import { mkdirSync } from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { IMPORT_COLUMNS, IMPORT_GUIDE, MAX_IMPORT_ROWS } from "../src/modules/imports/import-template.js";

const OUT = path.join(__dirname, "../../frontend/public/templates/mau-nhap-ho-nhan-khau.xlsx");
const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF9" } };
const LAST_ROW = MAX_IMPORT_ROWS + 1;

async function main() {
  const wb = new ExcelJS.Workbook();
  wb.creator = "BlueMoon";

  // Trang tính đầu tiên là dữ liệu: backend chỉ đọc trang này
  const ws = wb.addWorksheet("Dữ liệu", { views: [{ state: "frozen", ySplit: 1 }] });
  const widths: Record<keyof typeof IMPORT_COLUMNS, number> = {
    apartmentCode: 14, areaM2: 15, moveInDate: 17, fullName: 28,
    dateOfBirth: 14, gender: 11, identityNumber: 18, relationshipToHead: 20,
  };
  ws.columns = (Object.keys(IMPORT_COLUMNS) as (keyof typeof IMPORT_COLUMNS)[]).map((key) => ({
    header: IMPORT_COLUMNS[key],
    key,
    width: widths[key],
  }));
  const head = ws.getRow(1);
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = HEADER_FILL;
    c.border = { bottom: { style: "thin" } };
  });

  // CCCD là văn bản để giữ số 0 ở đầu; cột ngày hiển thị dd/mm/yyyy; giới tính chọn từ danh sách
  ws.getColumn("identityNumber").numFmt = "@";
  ws.getColumn("dateOfBirth").numFmt = "dd/mm/yyyy";
  ws.getColumn("moveInDate").numFmt = "dd/mm/yyyy";
  for (let r = 2; r <= LAST_ROW; r++) {
    ws.getCell(r, 6).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"Nam,Nữ,Khác"'],
      showErrorMessage: true,
      errorTitle: "Giới tính",
      error: 'Chọn "Nam", "Nữ" hoặc "Khác".',
    };
  }

  // Trang hướng dẫn kèm ví dụ (không được nhập)
  const guide = wb.addWorksheet("Hướng dẫn");
  guide.getColumn(1).width = 120;
  guide.addRow(["HƯỚNG DẪN NHẬP HỘ VÀ NHÂN KHẨU"]).font = { bold: true, size: 13 };
  guide.addRow([]);
  IMPORT_GUIDE.forEach((line, i) => {
    guide.addRow([`${i + 1}. ${line}`]).alignment = { wrapText: true, vertical: "top" };
  });
  guide.addRow([]);
  guide.addRow(["Ví dụ (điền vào trang Dữ liệu, không điền ở đây):"]).font = { bold: true };
  const example = [
    Object.values(IMPORT_COLUMNS),
    ["12A05", "72,5", "01/03/2024", "Nguyễn Văn An", "15/04/1980", "Nam", "001080012345", "Chủ hộ"],
    ["12A05", "", "", "Trần Thị Bình", "02/09/1983", "Nữ", "001183054321", "Vợ"],
    ["12A05", "", "", "Nguyễn Minh Khôi", "20/11/2016", "Nam", "", "Con"],
  ];
  for (const [i, values] of example.entries()) {
    const row = guide.addRow([values.join("  |  ")]);
    if (i === 0) row.font = { bold: true };
  }

  mkdirSync(path.dirname(OUT), { recursive: true });
  await wb.xlsx.writeFile(OUT);
  console.log(`Đã tạo ${path.relative(process.cwd(), OUT)}`);
}

void main();
