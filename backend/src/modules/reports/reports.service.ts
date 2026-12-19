import { prisma } from "../../lib/db.js";
import { getStatistics } from "../stats/stats.service.js";
import type { FeeReportQuery } from "./reports.schema.js";

// Báo cáo dùng nguyên kết quả của /api/stats để số liệu và quy tắc tính luôn giống nhau (US26).
export type FeeReportData = Awaited<ReturnType<typeof getStatistics>> & {
  preparedBy: string;
  preparedAt: Date;
};

export async function buildFeeReportData(q: FeeReportQuery, userId: number | null): Promise<FeeReportData> {
  const [stats, user] = await Promise.all([
    getStatistics(q),
    userId ? prisma.taiKhoan.findUnique({ where: { id: userId }, select: { hoTen: true } }) : null,
  ]);
  return { ...stats, preparedBy: user?.hoTen ?? "—", preparedAt: new Date() };
}
