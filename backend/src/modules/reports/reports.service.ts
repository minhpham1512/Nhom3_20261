import { prisma } from "../../lib/db.js";
import { getStatistics } from "../stats/stats.service.js";
import type { FeeReportQuery } from "./reports.schema.js";

// Báo cáo dùng nguyên kết quả của /api/stats để số liệu và quy tắc tính luôn giống nhau (US26).
export type FeeReportData = Awaited<ReturnType<typeof getStatistics>> & {
  preparedBy: string;
  preparedAt: Date;
};

/** Họ tên người lập/xuất báo cáo; không tìm thấy tài khoản thì "—". */
export async function preparerName(userId: number | null): Promise<string> {
  if (!userId) return "—";
  const user = await prisma.taiKhoan.findUnique({ where: { id: userId }, select: { hoTen: true } });
  return user?.hoTen ?? "—";
}

export async function buildFeeReportData(q: FeeReportQuery, userId: number | null): Promise<FeeReportData> {
  const [stats, preparedBy] = await Promise.all([getStatistics(q), preparerName(userId)]);
  return { ...stats, preparedBy, preparedAt: new Date() };
}
