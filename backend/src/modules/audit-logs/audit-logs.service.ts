import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import type { AuditAction } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import type { listAuditLogsQuery } from "./audit-logs.schema.js";

type AuditLogRow = Prisma.NhatKyThaoTacGetPayload<{
  include: { taiKhoan: { select: { tenDangNhap: true } } };
}>;

function toAuditLog(row: AuditLogRow) {
  return {
    id: Number(row.id),
    userId: row.taiKhoanId ?? 0,
    username: row.taiKhoan?.tenDangNhap ?? "",
    action: row.hanhDong as AuditAction,
    entityType: row.tenBang,
    entityId: row.banGhiId ?? 0,
    oldValue: (row.duLieuCu as Record<string, unknown> | null) ?? null,
    newValue: (row.duLieuMoi as Record<string, unknown> | null) ?? null,
    createdAt: row.thoiGian.toISOString(),
  };
}

export async function listAuditLogs(q: z.infer<typeof listAuditLogsQuery>) {
  const thoiGian: Prisma.DateTimeFilter = {};
  if (q.from) thoiGian.gte = new Date(q.from);
  if (q.to) thoiGian.lte = new Date(q.to);

  const where: Prisma.NhatKyThaoTacWhereInput = {
    ...(q.userId ? { taiKhoanId: q.userId } : {}),
    ...(q.action ? { hanhDong: q.action } : {}),
    ...(q.entityType ? { tenBang: q.entityType } : {}),
    ...(q.from || q.to ? { thoiGian } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.nhatKyThaoTac.count({ where }),
    prisma.nhatKyThaoTac.findMany({
      where,
      include: { taiKhoan: { select: { tenDangNhap: true } } },
      orderBy: [{ thoiGian: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);

  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map(toAuditLog),
  };
}
