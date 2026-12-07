import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";

export const contributionStatus = z.enum(["HOP_LE", "DA_HUY"]);

export const listContributionsQuery = z.object({
  campaignId: z.coerce.number().int().min(1).optional(),
  householdId: z.coerce.number().int().min(1).optional(),
  status: contributionStatus.optional(),
  ...pageQuery,
});

export const contributionCreateBody = z
  .object({
    campaignId: z.number().int().min(1),
    householdId: z.number().int().min(1),
    amount: z.number().int("Số tiền phải là số nguyên").min(1, "Số tiền đóng góp phải lớn hơn 0"),
    receivedAt: z.string().datetime({ offset: true, message: "receivedAt phải là thời điểm ISO 8601" }).optional(),
    confirmAfterEnd: z.boolean().default(false),
    note: z.string().trim().max(1000).optional(),
  })
  .strict();

export const contributionCancelBody = z
  .object({ reason: z.string().trim().min(1, "Bắt buộc nhập lý do hủy").max(1000) })
  .strict();
