import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";

export const auditActionEnum = z.enum([
  "CREATE",
  "UPDATE",
  "DELETE",
  "CANCEL",
  "STATUS_CHANGE",
  "RESET_PASSWORD",
]);

const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Thời điểm phải theo định dạng ISO date-time hợp lệ.");

export const listAuditLogsQuery = z
  .object({
    ...pageQuery,
    userId: z.coerce.number().int().min(1).optional(),
    // Tìm theo một phần tên đăng nhập, không phân biệt hoa thường (Trưởng BQT không xem được danh sách tài khoản)
    username: z.string().trim().min(1).optional(),
    action: auditActionEnum.optional(),
    entityType: z.string().trim().min(1).optional(),
    from: isoDateTime.optional(),
    to: isoDateTime.optional(),
  })
  .refine(
    (q) => !q.from || !q.to || Date.parse(q.from) <= Date.parse(q.to),
    {
      path: ["to"],
      message: "Thời điểm kết thúc (to) phải lớn hơn hoặc bằng thời điểm bắt đầu (from).",
    },
  );
