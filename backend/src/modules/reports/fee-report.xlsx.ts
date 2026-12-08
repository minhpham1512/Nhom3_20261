import ExcelJS from "exceljs";
import { REPORT_TITLE, dateTimeVN, periodRate, reportPeriodText } from "./report-format.js";
import type { FeeReportData } from "./reports.service.js";

const MONEY = '#,##0" đ"';
const PERCENT = '0.00"%"';
const HEADER_FILL: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8EEF9" } };

type Cell = string | number;

/** Một bảng: tiêu đề mục, hàng tiêu đề cột (tô nền), các hàng dữ liệu; numFmts áp theo cột. */
function addTable(ws: ExcelJS.Worksheet, title: string, headers: string[], rows: Cell[][], numFmts: (string | null)[]) {
  ws.addRow([]);
  ws.addRow([title]).font = { bold: true, size: 12 };

  const head = ws.addRow(headers);
  head.font = { bold: true };
  head.eachCell((c) => {
    c.fill = HEADER_FILL;
    c.border = { bottom: { style: "thin" } };
  });

  for (const values of rows) {
    const row = ws.addRow(values);
    numFmts.forEach((fmt, i) => {
      if (fmt) row.getCell(i + 1).numFmt = fmt;
    });
  }
  if (rows.length === 0) ws.addRow(["Không có dữ liệu"]).font = { italic: true };
}

export async function renderFeeReportXlsx(r: FeeReportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "BlueMoon";
  wb.created = r.preparedAt;

  const ws = wb.addWorksheet("Báo cáo thu phí");
  ws.columns = [{ width: 34 }, { width: 18 }, { width: 18 }, { width: 18 }, { width: 16 }, { width: 12 }];

  ws.mergeCells("A1:F1");
  const title = ws.getCell("A1");
  title.value = REPORT_TITLE;
  title.font = { bold: true, size: 14 };
  title.alignment = { horizontal: "center" };

  ws.addRow([]);
  ws.addRow(["Kỳ báo cáo", reportPeriodText(r.from, r.to, r.periodType)]);
  ws.addRow(["Ngày lập", dateTimeVN(r.preparedAt)]);
  ws.addRow(["Người lập", r.preparedBy]);
  for (const n of [3, 4, 5]) ws.getCell(`A${n}`).font = { bold: true };

  const t = r.totals;
  addTable(
    ws,
    "TỔNG HỢP",
    ["Phải thu", "Đã thu", "Còn nợ", "Tỷ lệ thu", "Hộ nộp đủ / tổng"],
    [[t.amountDue, t.amountCollected, t.amountRemaining, t.collectionRate, `${t.householdsPaid} / ${t.householdsTotal}`]],
    [MONEY, MONEY, MONEY, PERCENT, null],
  );

  addTable(
    ws,
    "THEO KHOẢN THU",
    ["Khoản thu", "Phải thu", "Đã thu", "Còn nợ", "Hộ nộp đủ", "Tỷ lệ"],
    r.byFee.map((f) => [f.feeName, f.amountDue, f.amountCollected, f.amountRemaining, f.householdsPaid, f.collectionRate]),
    [null, MONEY, MONEY, MONEY, null, PERCENT],
  );

  addTable(
    ws,
    "THEO ĐỢT ĐÓNG GÓP",
    ["Đợt đóng góp", "Tổng tiền", "Số hộ đóng góp"],
    r.byCampaign.map((c) => [c.campaignName, c.totalAmount, c.householdsContributed]),
    [null, MONEY, null],
  );

  addTable(
    ws,
    "THEO KỲ",
    ["Kỳ", "Phải thu", "Đã thu", "Tỷ lệ"],
    r.byPeriod.map((p) => [p.period, p.amountDue, p.amountCollected, periodRate(p.amountCollected, p.amountDue)]),
    [null, MONEY, MONEY, PERCENT],
  );

  return Buffer.from(await wb.xlsx.writeBuffer());
}
