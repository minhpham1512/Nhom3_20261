import { z } from "zod";
import { monthString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

// GET /api/debts (US21): một kỳ (month) hoặc một khoảng kỳ (fromMonth/toMonth), không dùng cùng lúc.
export const listDebtsQuery = z
  .object({
    month: monthString.optional(),
    fromMonth: monthString.optional(),
    toMonth: monthString.optional(),
    householdId: z.coerce.number().int().min(1).optional(),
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
