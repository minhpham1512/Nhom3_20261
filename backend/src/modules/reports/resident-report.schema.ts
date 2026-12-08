import { z } from "zod";
import { today } from "../../lib/dates.js";
import { dateString } from "../../lib/schemas.js";

export const residentReportType = z.enum(["HOUSEHOLDS", "MEMBERS", "RESIDENCE_RECORDS"]);
export type ResidentReportType = z.infer<typeof residentReportType>;

/**
 * US12. HOUSEHOLDS, MEMBERS dùng asOf (mặc định hôm nay, không ở tương lai);
 * RESIDENCE_RECORDS bắt buộc from/to với from không lớn hơn to.
 */
export const residentReportQuery = z
  .object({
    reportType: residentReportType,
    asOf: dateString.optional(),
    from: dateString.optional(),
    to: dateString.optional(),
  })
  .superRefine((q, ctx) => {
    if (q.reportType === "RESIDENCE_RECORDS") {
      if (!q.from) ctx.addIssue({ code: "custom", path: ["from"], message: "Cần chọn ngày bắt đầu." });
      if (!q.to) ctx.addIssue({ code: "custom", path: ["to"], message: "Cần chọn ngày kết thúc." });
      if (q.from && q.to && q.from > q.to) {
        ctx.addIssue({ code: "custom", path: ["from"], message: "from không được lớn hơn to" });
      }
    } else if (q.asOf && q.asOf > today()) {
      ctx.addIssue({ code: "custom", path: ["asOf"], message: "Ngày chốt dữ liệu không được ở tương lai." });
    }
  });

export type ResidentReportQuery = z.infer<typeof residentReportQuery>;
