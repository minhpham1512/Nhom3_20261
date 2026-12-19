import { z } from "zod";
import { dateString } from "../../lib/schemas.js";

export const periodType = z.enum(["MONTH", "QUARTER", "YEAR"]);
export type PeriodType = z.infer<typeof periodType>;

export const statsQuery = z
  .object({
    periodType,
    from: dateString,
    to: dateString,
  })
  .refine((q) => q.from <= q.to, {
    message: "from không được lớn hơn to",
    path: ["from"],
  });

export type StatsQuery = z.infer<typeof statsQuery>;