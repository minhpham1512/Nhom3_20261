import assert from "node:assert/strict";
import { describe, it } from "node:test";
import ExcelJS from "exceljs";
import { today } from "../src/lib/dates.js";
import { renderFeeReportPdf } from "../src/modules/reports/fee-report.pdf.js";
import { renderFeeReportXlsx } from "../src/modules/reports/fee-report.xlsx.js";
import {
  REPORT_TITLE,
  dateTimeVN,
  dmy,
  periodRate,
  reportPeriodText,
} from "../src/modules/reports/report-format.js";
import { feeReportQuery } from "../src/modules/reports/reports.schema.js";
import type { FeeReportData } from "../src/modules/reports/reports.service.js";
import { residentReportQuery } from "../src/modules/reports/resident-report.schema.js";
import type { TableReport } from "../src/modules/reports/resident-report.service.js";
import { renderTableReportXlsx } from "../src/modules/reports/resident-report.xlsx.js";
import { statsQuery } from "../src/modules/stats/stats.schema.js";

const sampleFeeReport: FeeReportData = {
  periodType: "MONTH",
  from: "2026-10-01",
  to: "2026-12-31",
  preparedBy: "Trưởng BQT",
  preparedAt: new Date("2026-12-20T03:15:00.000Z"),
  totals: {
    amountDue: 10_000_000,
    amountCollected: 7_500_000,
    amountRemaining: 2_500_000,
    collectionRate: 75,
    householdsPaid: 3,
    householdsTotal: 4,
  },
  byFee: [
    {
      feeId: 1,
      feeName: "Phí quản lý",
      amountDue: 10_000_000,
      amountCollected: 7_500_000,
      amountRemaining: 2_500_000,
      collectionRate: 75,
      householdsPaid: 3,
    },
  ],
  byCampaign: [
    {
      campaignId: 1,
      campaignName: "Quỹ khuyến học",
      totalAmount: 1_500_000,
      householdsContributed: 3,
    },
  ],
  byPeriod: [
    { period: "2026-10", amountDue: 5_000_000, amountCollected: 5_000_000 },
    { period: "2026-11", amountDue: 5_000_000, amountCollected: 2_500_000 },
  ],
};

const emptyFeeReport: FeeReportData = {
  ...sampleFeeReport,
  totals: {
    amountDue: 0,
    amountCollected: 0,
    amountRemaining: 0,
    collectionRate: 0,
    householdsPaid: 0,
    householdsTotal: 0,
  },
  byFee: [],
  byCampaign: [],
  byPeriod: [],
};

describe("EP05 - Schema thống kê & báo cáo", () => {
  it("statsQuery và feeReportQuery chặn from > to", () => {
    assert.equal(
      statsQuery.safeParse({ periodType: "MONTH", from: "2026-01-01", to: "2026-12-31" }).success,
      true,
    );
    assert.equal(
      statsQuery.safeParse({ periodType: "MONTH", from: "2026-12-31", to: "2026-01-01" }).success,
      false,
    );
    assert.equal(
      feeReportQuery.safeParse({
        format: "xlsx",
        periodType: "QUARTER",
        from: "2026-01-01",
        to: "2026-06-30",
      }).success,
      true,
    );
    assert.equal(
      feeReportQuery.safeParse({
        format: "csv",
        periodType: "QUARTER",
        from: "2026-01-01",
        to: "2026-06-30",
      }).success,
      false,
    );
  });

  it("residentReportQuery kiểm tra riêng RESIDENCE_RECORDS và asOf không ở tương lai", () => {
    assert.equal(
      residentReportQuery.safeParse({ reportType: "HOUSEHOLDS", asOf: today() }).success,
      true,
    );
    assert.equal(
      residentReportQuery.safeParse({ reportType: "MEMBERS", asOf: "2099-01-01" }).success,
      false,
    );
    assert.equal(residentReportQuery.safeParse({ reportType: "RESIDENCE_RECORDS" }).success, false);
    assert.equal(
      residentReportQuery.safeParse({
        reportType: "RESIDENCE_RECORDS",
        from: "2026-12-01",
        to: "2026-11-01",
      }).success,
      false,
    );
    assert.equal(
      residentReportQuery.safeParse({
        reportType: "RESIDENCE_RECORDS",
        from: "2026-11-01",
        to: "2026-12-01",
      }).success,
      true,
    );
  });
});

describe("EP05 - Hàm định dạng báo cáo (report-format)", () => {
  it("dmy, dateTimeVN, reportPeriodText và periodRate trả về kết quả chính xác", () => {
    assert.equal(dmy("2026-12-06"), "06/12/2026");
    assert.equal(dateTimeVN(new Date("2026-12-20T03:15:00.000Z")), "20/12/2026 10:15");
    assert.equal(
      reportPeriodText("2026-10-01", "2026-12-31", "QUARTER"),
      "01/10/2026 – 31/12/2026 (theo quý)",
    );
    assert.equal(periodRate(0, 0), 0);
    assert.equal(periodRate(1, 3), 33.33);
    assert.equal(periodRate(2, 3), 66.66); // làm tròn xuống
  });
});

describe("EP05 - Xuất báo cáo Excel & PDF", () => {
  it("renderFeeReportXlsx tạo file Excel hợp lệ có dữ liệu và xử lý bảng rỗng", async () => {
    const buf = await renderFeeReportXlsx(sampleFeeReport);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Báo cáo thu phí");
    assert.ok(ws);
    assert.equal(ws.getCell("A1").value, REPORT_TITLE);
    const values: string[] = [];
    ws.eachRow((row) => {
      row.eachCell((cell) => values.push(String(cell.value ?? "")));
    });
    assert.ok(values.includes("Phí quản lý"));
    assert.ok(values.includes("Quỹ khuyến học"));
    assert.ok(values.includes("2026-10"));

    const emptyBuf = await renderFeeReportXlsx(emptyFeeReport);
    const emptyWb = new ExcelJS.Workbook();
    await emptyWb.xlsx.load(emptyBuf as unknown as ArrayBuffer);
    const emptyWs = emptyWb.getWorksheet("Báo cáo thu phí");
    assert.ok(emptyWs);
    const emptyValues: string[] = [];
    emptyWs.eachRow((row) => {
      row.eachCell((cell) => emptyValues.push(String(cell.value ?? "")));
    });
    assert.ok(emptyValues.includes("Không có dữ liệu"));
  });

  it("renderFeeReportPdf tạo PDF hợp lệ bắt đầu bằng %PDF- cho cả dữ liệu đầy đủ và rỗng", async () => {
    const buf = await renderFeeReportPdf(sampleFeeReport);
    assert.ok(buf.length > 500);
    assert.equal(buf.subarray(0, 5).toString("ascii"), "%PDF-");

    const emptyBuf = await renderFeeReportPdf(emptyFeeReport);
    assert.ok(emptyBuf.length > 500);
    assert.equal(emptyBuf.subarray(0, 5).toString("ascii"), "%PDF-");
  });

  it("renderTableReportXlsx tạo file Excel hộ/nhân khẩu có freeze header và dòng dữ liệu", async () => {
    const report: TableReport = {
      title: "DANH SÁCH HỘ GIA ĐÌNH",
      sheetName: "Hộ gia đình",
      scope: ["Ngày chốt", "20/12/2026"],
      preparedBy: "Cán bộ cư dân",
      preparedAt: new Date("2026-12-20T03:15:00.000Z"),
      summary: [["Tổng số hộ", 1]],
      columns: [
        { header: "STT", width: 6 },
        { header: "Mã căn", width: 12 },
        { header: "Chủ hộ", width: 25 },
      ],
      rows: [[1, "12A05", "Nguyễn Văn An"]],
      fileName: "ho-gia-dinh.xlsx",
    };

    const buf = await renderTableReportXlsx(report);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Hộ gia đình");
    assert.ok(ws);
    assert.equal(ws.getCell("A1").value, "DANH SÁCH HỘ GIA ĐÌNH");
    assert.equal(ws.views[0]?.state, "frozen");
    const values: string[] = [];
    ws.eachRow((row) => {
      row.eachCell((cell) => values.push(String(cell.value ?? "")));
    });
    assert.ok(values.includes("12A05"));
    assert.ok(values.includes("Nguyễn Văn An"));
  });
});
