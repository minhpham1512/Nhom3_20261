import { z } from "zod";
import { boolQuery, dateString, monthString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

export const dueStatus = z.enum(["CHUA_NOP", "NOP_THIEU", "DA_NOP"]);

export const listDuesQuery = z
  .object({
    month: monthString.optional(),
    fromMonth: monthString.optional(),
    toMonth: monthString.optional(),
    householdId: z.coerce.number().int().min(1).optional(),
    feeId: z.coerce.number().int().min(1).optional(),
    status: dueStatus.optional(),
    outstandingOnly: boolQuery.default("false"),
    ...pageQuery,
  })
  .refine((q) => !(q.month && (q.fromMonth || q.toMonth)), {
    message: "Không dùng month cùng lúc với fromMonth/toMonth",
    path: ["month"],
  })
  .refine((q) => !(q.fromMonth && q.toMonth && q.fromMonth > q.toMonth), {
    message: "fromMonth không được sau toMonth",
    path: ["fromMonth"],
  });

export const generateDuesBody = z
  .object({
    month: monthString,
    dueDate: dateString.optional(),
  })
  .strict()
  .refine((b) => !b.dueDate || b.dueDate.slice(0, 7) >= b.month, {
    message: "Hạn nộp không được trước kỳ thu",
    path: ["dueDate"],
  });

export const dueNotificationsBody = z
  .object({
    month: monthString,
    householdIds: z.array(z.coerce.number().int().min(1)).optional(),
  })
  .strict();
