import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { listDebtsQuery } from "../src/modules/debts/debts.schema.js";
import {
  dueNotificationsBody,
  generateDuesBody,
  listDuesQuery,
} from "../src/modules/dues/dues.schema.js";
import { myDuesQuery, myReceiptsQuery } from "../src/modules/my-household/my-household.schema.js";
import { renderReceiptHtml } from "../src/modules/receipts/receipts.print.js";
import {
  householdReceiptHistoryQuery,
  printQuery,
  receiptCancelBody,
  receiptCreateBody,
} from "../src/modules/receipts/receipts.schema.js";

describe("EP04 - Khoản phải nộp (dues.schema)", () => {
  it("listDuesQuery chặn dùng month cùng fromMonth/toMonth và fromMonth > toMonth", () => {
    assert.equal(listDuesQuery.safeParse({ month: "2026-11" }).success, true);
    assert.equal(
      listDuesQuery.safeParse({ fromMonth: "2026-09", toMonth: "2026-11" }).success,
      true,
    );
    assert.equal(
      listDuesQuery.safeParse({ month: "2026-11", fromMonth: "2026-09" }).success,
      false,
    );
    assert.equal(
      listDuesQuery.safeParse({ fromMonth: "2026-12", toMonth: "2026-11" }).success,
      false,
    );
  });

  it("generateDuesBody chặn dueDate trước kỳ thu", () => {
    assert.equal(generateDuesBody.safeParse({ month: "2026-11", dueDate: "2026-11-25" }).success, true);
    assert.equal(generateDuesBody.safeParse({ month: "2026-11", dueDate: "2026-10-31" }).success, false);
    assert.equal(dueNotificationsBody.safeParse({ month: "2026-11", householdIds: [1, 2] }).success, true);
  });
});

describe("EP04 - Phiếu thu (receipts.schema & receipts.print)", () => {
  it("receiptCreateBody chặn danh sách rỗng, dueId trùng lặp và số tiền <= 0", () => {
    assert.equal(
      receiptCreateBody.safeParse({
        householdId: 1,
        payerName: "Nguyễn Văn A",
        items: [{ dueId: 10, amount: 500000 }],
      }).success,
      true,
    );
    assert.equal(receiptCreateBody.safeParse({ householdId: 1, items: [] }).success, false);
    assert.equal(
      receiptCreateBody.safeParse({
        householdId: 1,
        items: [
          { dueId: 10, amount: 200000 },
          { dueId: 10, amount: 300000 },
        ],
      }).success,
      false,
    );
    assert.equal(
      receiptCreateBody.safeParse({
        householdId: 1,
        items: [{ dueId: 10, amount: 0 }],
      }).success,
      false,
    );
  });

  it("receiptCancelBody, householdReceiptHistoryQuery và printQuery hoạt động đúng", () => {
    assert.equal(receiptCancelBody.safeParse({ reason: "Thu trùng" }).success, true);
    assert.equal(receiptCancelBody.safeParse({ reason: "" }).success, false);
    assert.equal(householdReceiptHistoryQuery.parse({ year: "2026" }).year, 2026);
    assert.equal(printQuery.parse({}).format, "html");
    assert.equal(printQuery.parse({ format: "pdf" }).format, "pdf");
  });

  it("renderReceiptHtml hiển thị bản gốc, bản sao, dấu ĐÃ HỦY và escape XSS", () => {
    const baseReceipt = {
      id: 1,
      receiptNumber: "PT-2026-0001",
      householdId: 1,
      apartmentCode: "12A05",
      payerName: "Nguyễn Văn A",
      paidAt: "2026-12-06T07:05:00.000Z", // 14:05 giờ Việt Nam
      collectedBy: 2,
      collectedByName: "Kế toán A",
      totalAmount: 1250000,
      amountInWords: "Một triệu hai trăm năm mươi nghìn đồng",
      note: "Chuyển khoản",
      status: "HOP_LE" as const,
      cancelledAt: null,
      cancellationReason: null,
      printCount: 1,
      items: [{ dueId: 10, feeName: "Phí quản lý", month: "2026-12", amount: 1250000 }],
    };

    const originalHtml = renderReceiptHtml(baseReceipt);
    assert.ok(originalHtml.includes("Bản gốc"));
    assert.ok(originalHtml.includes("06/12/2026 14:05"));
    assert.ok(originalHtml.includes("12/2026"));
    assert.ok(!originalHtml.includes("ĐÃ HỦY"));

    const copyHtml = renderReceiptHtml({ ...baseReceipt, printCount: 2 });
    assert.ok(copyHtml.includes("BẢN SAO (lần in thứ 2)"));

    const xssCancelledHtml = renderReceiptHtml({
      ...baseReceipt,
      payerName: '<script>alert("xss")</script>',
      note: "<b>note</b>",
      items: [{ dueId: 10, feeName: "<img src=x>", month: "2026-12", amount: 1250000 }],
      status: "DA_HUY",
      cancelledAt: "2026-12-07T02:00:00.000Z",
      cancellationReason: "<script>bad()</script>",
    });
    assert.ok(xssCancelledHtml.includes("ĐÃ HỦY"));
    assert.ok(xssCancelledHtml.includes("07/12/2026 09:00"));
    assert.ok(!xssCancelledHtml.includes("<script>"));
    assert.ok(xssCancelledHtml.includes("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;"));
    assert.ok(xssCancelledHtml.includes("&lt;b&gt;note&lt;/b&gt;"));
    assert.ok(xssCancelledHtml.includes("&lt;img src=x&gt;"));
    assert.ok(xssCancelledHtml.includes("&lt;script&gt;bad()&lt;/script&gt;"));
  });
});

describe("EP04 - Công nợ & cổng cư dân (debts & my-household)", () => {
  it("listDebtsQuery chặn xung đột month và khoảng tháng sai", () => {
    assert.equal(listDebtsQuery.safeParse({ month: "2026-12" }).success, true);
    assert.equal(
      listDebtsQuery.safeParse({ month: "2026-12", toMonth: "2026-12" }).success,
      false,
    );
    assert.equal(
      listDebtsQuery.safeParse({ fromMonth: "2026-12", toMonth: "2026-10" }).success,
      false,
    );
  });

  it("myDuesQuery và myReceiptsQuery áp dụng giá trị mặc định", () => {
    const dues = myDuesQuery.parse({});
    assert.equal(dues.outstandingOnly, false);
    assert.equal(dues.page, 1);
    assert.equal(dues.pageSize, 20);

    const receipts = myReceiptsQuery.parse({ page: "2", pageSize: "10" });
    assert.equal(receipts.page, 2);
    assert.equal(receipts.pageSize, 10);
  });
});
