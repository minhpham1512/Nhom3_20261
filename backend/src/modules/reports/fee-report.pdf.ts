import path from "node:path";
import PDFDocument from "pdfkit";
import { REPORT_TITLE, dateTimeVN, periodRate, reportPeriodText } from "./report-format.js";
import type { FeeReportData } from "./reports.service.js";

// Font có dấu tiếng Việt; font mặc định của PDF (Helvetica) không có.
const FONT_DIR = path.join(__dirname, "../../../assets/fonts");
const MARGIN = 40;
const ROW_H = 20;
const HEADER_BG = "#E8EEF9"; // cùng màu nền tiêu đề cột với file Excel

const money = (n: number) => `${n.toLocaleString("vi-VN")} đ`;
const percent = (n: number) =>
  `${n.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

/** width là tỷ lệ giữa các cột, không phải điểm. */
type Column = { header: string; width: number; align?: "left" | "right" };

/** Vẽ một bảng: tiêu đề mục, hàng tiêu đề cột, các hàng dữ liệu; tự sang trang và lặp lại tiêu đề cột. */
function drawTable(doc: PDFKit.PDFDocument, title: string, cols: Column[], rows: string[][]) {
  const usable = doc.page.width - MARGIN * 2;
  const total = cols.reduce((s, c) => s + c.width, 0);
  const widths = cols.map((c) => (c.width / total) * usable);
  const bottom = () => doc.page.height - MARGIN;

  const drawRow = (cells: string[], bold: boolean, fill?: string) => {
    const y = doc.y;
    if (fill) doc.rect(MARGIN, y, usable, ROW_H).fill(fill);
    doc.fillColor("#000").font(bold ? "bold" : "regular").fontSize(9);
    let x = MARGIN;
    cells.forEach((text, i) => {
      doc.text(text, x + 4, y + 6, {
        width: widths[i] - 8,
        height: ROW_H - 6,
        ellipsis: true,
        align: cols[i].align ?? "left",
      });
      x += widths[i];
    });
    doc
      .moveTo(MARGIN, y + ROW_H)
      .lineTo(MARGIN + usable, y + ROW_H)
      .lineWidth(0.5)
      .strokeColor("#D0D7E2")
      .stroke();
    doc.x = MARGIN;
    doc.y = y + ROW_H;
  };
  const headerRow = () => drawRow(cols.map((c) => c.header), true, HEADER_BG);

  // Tiêu đề mục không nằm một mình cuối trang: cần đủ chỗ cho tiêu đề + hàng cột + 1 hàng
  if (doc.y + 30 + ROW_H * 2 > bottom()) doc.addPage();
  doc.moveDown(0.8).font("bold").fontSize(11).fillColor("#000").text(title, MARGIN);
  doc.moveDown(0.3);
  headerRow();

  if (rows.length === 0) drawRow(["Không có dữ liệu"], false);
  for (const r of rows) {
    if (doc.y + ROW_H > bottom()) {
      doc.addPage();
      headerRow();
    }
    drawRow(r, false);
  }
}

export function renderFeeReportPdf(r: FeeReportData): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true, // giữ các trang lại để cuối cùng đánh số "Trang x/y"
    info: { Title: REPORT_TITLE, Author: "BlueMoon" },
  });
  doc.registerFont("regular", path.join(FONT_DIR, "BeVietnamPro-Regular.ttf"));
  doc.registerFont("bold", path.join(FONT_DIR, "BeVietnamPro-Bold.ttf"));

  // pdfkit phát dữ liệu dạng luồng: gom các mảnh lại thành một Buffer
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.font("bold").fontSize(15).text(REPORT_TITLE, { align: "center" }).moveDown(0.8);
  const meta: [string, string][] = [
    ["Kỳ báo cáo", reportPeriodText(r.from, r.to, r.periodType)],
    ["Ngày lập", dateTimeVN(r.preparedAt)],
    ["Người lập", r.preparedBy],
  ];
  for (const [label, value] of meta) {
    doc.font("bold").fontSize(10).text(`${label}: `, { continued: true }).font("regular").text(value);
  }

  const t = r.totals;
  drawTable(
    doc,
    "TỔNG HỢP",
    [
      { header: "Phải thu", width: 3, align: "right" },
      { header: "Đã thu", width: 3, align: "right" },
      { header: "Còn nợ", width: 3, align: "right" },
      { header: "Tỷ lệ thu", width: 2, align: "right" },
      { header: "Hộ nộp đủ / tổng", width: 2.5, align: "right" },
    ],
    [
      [
        money(t.amountDue),
        money(t.amountCollected),
        money(t.amountRemaining),
        percent(t.collectionRate),
        `${t.householdsPaid} / ${t.householdsTotal}`,
      ],
    ],
  );

  drawTable(
    doc,
    "THEO KHOẢN THU",
    [
      { header: "Khoản thu", width: 4 },
      { header: "Phải thu", width: 2.6, align: "right" },
      { header: "Đã thu", width: 2.6, align: "right" },
      { header: "Còn nợ", width: 2.6, align: "right" },
      { header: "Hộ nộp đủ", width: 1.6, align: "right" },
      { header: "Tỷ lệ", width: 1.6, align: "right" },
    ],
    r.byFee.map((f) => [
      f.feeName,
      money(f.amountDue),
      money(f.amountCollected),
      money(f.amountRemaining),
      String(f.householdsPaid),
      percent(f.collectionRate),
    ]),
  );

  drawTable(
    doc,
    "THEO ĐỢT ĐÓNG GÓP",
    [
      { header: "Đợt đóng góp", width: 5 },
      { header: "Tổng tiền", width: 3, align: "right" },
      { header: "Số hộ đóng góp", width: 2, align: "right" },
    ],
    r.byCampaign.map((c) => [c.campaignName, money(c.totalAmount), String(c.householdsContributed)]),
  );

  drawTable(
    doc,
    "THEO KỲ",
    [
      { header: "Kỳ", width: 2 },
      { header: "Phải thu", width: 3, align: "right" },
      { header: "Đã thu", width: 3, align: "right" },
      { header: "Tỷ lệ", width: 2, align: "right" },
    ],
    r.byPeriod.map((p) => [
      p.period,
      money(p.amountDue),
      money(p.amountCollected),
      percent(periodRate(p.amountCollected, p.amountDue)),
    ]),
  );

  // Đánh số trang ở chân trang (tạm bỏ lề dưới để chữ không đẩy sang trang mới)
  const { start, count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    doc.switchToPage(start + i);
    doc.page.margins.bottom = 0;
    doc
      .font("regular")
      .fontSize(8)
      .fillColor("#666")
      .text(`Trang ${i + 1}/${count}`, MARGIN, doc.page.height - 28, {
        width: doc.page.width - MARGIN * 2,
        align: "right",
      });
  }

  doc.end();
  return done;
}
