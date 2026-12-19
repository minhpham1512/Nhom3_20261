import { z } from "zod";
import { dateString } from "../../lib/schemas.js";
import { periodType } from "../stats/stats.schema.js";

export const feeReportQuery = z
  .object({
    format: z.enum(["xlsx", "pdf"]),
    periodType,
    from: dateString,
    to: dateString,
  })
  .refine((q) => q.from <= q.to, {
    message: "from không được lớn hơn to",
    path: ["from"],
  });

export type FeeReportQuery = z.infer<typeof feeReportQuery>;
