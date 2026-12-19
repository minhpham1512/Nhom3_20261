import ExcelJS from "exceljs";
import { dateTimeVN } from "./report-format.js";
import type { TableReport } from "./resident-report.service.js";

const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF9" } };

/** Báo cáo hộ/nhân khẩu (US12): tiêu đề, phạm vi, ngày xuất, người xuất, tóm tắt rồi đến bảng dữ liệu. */
export async function renderTableReportXlsx(r: TableReport): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "BlueMoon";
  wb.created = r.preparedAt;

  const ws = wb.addWorksheet(r.sheetName);
  ws.columns = r.columns.map((c) => ({ width: c.width }));
  const lastCol = r.columns.length;

  ws.mergeCells(1, 1, 1, lastCol);
  const title = ws.getCell(1, 1);
  title.value = r.title;
  title.font = { bold: true, size: 14 };
  title.alignment = { horizontal: "center" };
  ws.mergeCells(2, 1, 2, lastCol);
  const subtitle = ws.getCell(2, 1);
  subtitle.value = "Chung cư BlueMoon";
  subtitle.alignment = { horizontal: "center" };

  ws.addRow([]);
  const meta: [string, string | number][] = [
    r.scope,
    ["Ngày xuất", dateTimeVN(r.preparedAt)],
    ["Người xuất", r.preparedBy],
    ...r.summary,
  ];
  // Nhãn ở cột A–B (gộp) cho dễ đọc khi cột A là STT hẹp
  for (const [label, value] of meta) {
    const row = ws.addRow([label, null, value]);
    ws.mergeCells(row.number, 1, row.number, 2);
    row.getCell(1).font = { bold: true };
    row.getCell(3).alignment = { horizontal: "left" };
  }

  ws.addRow([]);
  const head = ws.addRow(r.columns.map((c) => c.header));
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = HEADER_FILL;
    c.border = { bottom: { style: "thin" } };
    c.alignment = { vertical: "middle", wrapText: true };
  });
  // Cố định phần đầu và hàng tiêu đề cột khi cuộn bảng dài
  ws.views = [{ state: "frozen", ySplit: head.number }];

  for (const values of r.rows) {
    const row = ws.addRow(values);
    r.columns.forEach((c, i) => {
      if (c.numFmt) row.getCell(i + 1).numFmt = c.numFmt;
    });
  }
  ws.autoFilter = { from: { row: head.number, column: 1 }, to: { row: head.number + r.rows.length, column: lastCol } };

  return Buffer.from(await wb.xlsx.writeBuffer());
}
