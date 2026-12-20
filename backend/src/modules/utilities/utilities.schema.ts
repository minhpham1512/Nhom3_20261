import { z } from "zod";
import { dateString, monthString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

export const listUtilityChargesQuery = z.object({
  month: monthString,
  // Tìm theo mã căn (một phần, không phân biệt hoa thường)
  apartmentCode: z.string().trim().min(1).optional(),
  ...pageQuery,
});

export const utilityChargesBody = z
  .object({
    month: monthString,
    feeId: z.number().int().min(1),
    dueDate: dateString.optional(),
    items: z
      .array(
        z
          .object({
            householdId: z.number().int().min(1),
            amount: z.number().int("Số tiền phải là số nguyên").min(0, "Số tiền không được âm"),
          })
          .strict(),
      )
      .min(1)
      .max(500),
  })
  .strict()
  .refine((b) => new Set(b.items.map((i) => i.householdId)).size === b.items.length, {
    message: "Mỗi hộ chỉ xuất hiện một lần trong danh sách",
    path: ["items"],
  })
  .refine((b) => !b.dueDate || b.dueDate.slice(0, 7) >= b.month, {
    message: "Hạn nộp không được trước kỳ thu",
    path: ["dueDate"],
  });

export const utilityDueDateBody = z
  .object({
    month: monthString,
    dueDate: dateString,
    // Bỏ trống: mọi khoản nhập tay của kỳ
    feeId: z.number().int().min(1).optional(),
  })
  .strict()
  .refine((b) => b.dueDate.slice(0, 7) >= b.month, {
    message: "Hạn nộp không được trước kỳ thu",
    path: ["dueDate"],
  });
