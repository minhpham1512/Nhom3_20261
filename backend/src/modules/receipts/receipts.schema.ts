import { z } from "zod";
import { monthString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

export const receiptStatus = z.enum(["HOP_LE", "DA_HUY"]);

export const listReceiptsQuery = z.object({
  householdId: z.coerce.number().int().min(1).optional(),
  // Kỳ = tháng của ngày thu (giờ Việt Nam)
  month: monthString.optional(),
  status: receiptStatus.optional(),
  collectedBy: z.coerce.number().int().min(1).optional(),
  ...pageQuery,
});

// GET /api/households/{householdId}/receipts (US24): lọc theo năm (giờ Việt Nam) hoặc khoản thu.
export const householdReceiptHistoryQuery = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  feeId: z.coerce.number().int().min(1).optional(),
  ...pageQuery,
});

const receiptItemInput = z
  .object({
    dueId: z.number().int().min(1),
    amount: z.number().int("Số tiền phải là số nguyên").min(1, "Số tiền phải lớn hơn 0"),
  })
  .strict();

export const receiptCreateBody = z
  .object({
    householdId: z.number().int().min(1),
    payerName: z.string().trim().min(1).max(100).optional(),
    paidAt: z.string().datetime({ offset: true, message: "paidAt phải là thời điểm ISO 8601" }).optional(),
    note: z.string().trim().max(1000).optional(),
    items: z.array(receiptItemInput).min(1),
  })
  .strict()
  .superRefine((b, ctx) => {
    // Mỗi dueId chỉ xuất hiện một lần
    const seen = new Set<number>();
    b.items.forEach((item, i) => {
      if (seen.has(item.dueId)) {
        ctx.addIssue({ code: "custom", path: ["items", i, "dueId"], message: "Khoản phải nộp bị lặp trong phiếu" });
      }
      seen.add(item.dueId);
    });
  });

export const receiptCancelBody = z
  .object({ reason: z.string().trim().min(1, "Bắt buộc nhập lý do hủy").max(1000) })
  .strict();

export const printQuery = z.object({ format: z.enum(["html", "pdf"]).default("html") });
