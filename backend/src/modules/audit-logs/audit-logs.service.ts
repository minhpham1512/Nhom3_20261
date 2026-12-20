import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import type { AuditAction } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import type { listAuditLogsQuery } from "./audit-logs.schema.js";

type AuditLogRow = Prisma.NhatKyThaoTacGetPayload<{
  include: { taiKhoan: { select: { tenDangNhap: true } } };
}>;

/** Khoản thu của nhật ký lập/nhập tiền (những nhật ký này không gắn với một bản ghi cụ thể). */
function feeIdOf(row: AuditLogRow): number | null {
  const feeId = (row.duLieuMoi as Record<string, unknown> | null)?.feeId;
  return typeof feeId === "number" ? feeId : null;
}

const labelKey = (table: string, id: number) => `${table}:${id}`;

/**
 * Tên dễ đọc của các đối tượng trong một trang nhật ký (mã căn, biển số, số phiếu...), tra theo lô.
 * Nhiều nhật ký chỉ lưu id và phần thay đổi nên phải lấy tên hiện tại từ bảng gốc.
 */
async function entityLabels(rows: AuditLogRow[]): Promise<Map<string, string>> {
  const idsOf = (table: string) => [
    ...new Set(rows.flatMap((r) => (r.tenBang === table && r.banGhiId ? [r.banGhiId] : []))),
  ];
  const household = { select: { canHo: { select: { maCanHo: true } } } } as const;
  const member = { select: { hoTen: true, hoGiaDinh: household } } as const;
  const inIds = (ids: number[]) => ({ id: { in: ids } });
  const feeIds = rows.flatMap((r) => (r.tenBang === "phi_phai_nop" ? (feeIdOf(r) ?? []) : []));

  const [users, households, members, events, residences, vehicles, fees, campaigns, receipts] = await Promise.all([
    prisma.taiKhoan.findMany({ where: inIds(idsOf("tai_khoan")), select: { id: true, tenDangNhap: true } }),
    prisma.hoGiaDinh.findMany({ where: inIds(idsOf("ho_gia_dinh")), select: { id: true, ...household.select } }),
    prisma.nhanKhau.findMany({ where: inIds(idsOf("nhan_khau")), select: { id: true, ...member.select } }),
    prisma.bienDongNhanKhau.findMany({
      where: inIds(idsOf("bien_dong_nhan_khau")),
      select: { id: true, nhanKhau: member },
    }),
    prisma.tamTruTamVang.findMany({ where: inIds(idsOf("tam_tru_tam_vang")), select: { id: true, nhanKhau: member } }),
    prisma.phuongTien.findMany({
      where: inIds(idsOf("phuong_tien")),
      select: { id: true, bienSo: true, hoGiaDinh: household },
    }),
    prisma.khoanThu.findMany({
      where: inIds([...new Set([...idsOf("khoan_thu"), ...feeIds])]),
      select: { id: true, tenKhoanThu: true },
    }),
    prisma.dotDongGop.findMany({ where: inIds(idsOf("dot_dong_gop")), select: { id: true, tenDot: true } }),
    prisma.phieuThu.findMany({
      where: inIds(idsOf("phieu_thu")),
      select: { id: true, soPhieu: true, hoGiaDinh: household },
    }),
  ]);

  const labels = new Map<string, string>();
  const add = (table: string, id: number, name: string, apartment?: string) =>
    labels.set(labelKey(table, id), apartment ? `${name} (căn ${apartment})` : name);
  users.forEach((r) => add("tai_khoan", r.id, r.tenDangNhap));
  households.forEach((r) => add("ho_gia_dinh", r.id, `căn ${r.canHo.maCanHo}`));
  members.forEach((r) => add("nhan_khau", r.id, r.hoTen, r.hoGiaDinh.canHo.maCanHo));
  events.forEach((r) => add("bien_dong_nhan_khau", r.id, r.nhanKhau.hoTen, r.nhanKhau.hoGiaDinh.canHo.maCanHo));
  residences.forEach((r) => add("tam_tru_tam_vang", r.id, r.nhanKhau.hoTen, r.nhanKhau.hoGiaDinh.canHo.maCanHo));
  vehicles.forEach((r) => add("phuong_tien", r.id, r.bienSo, r.hoGiaDinh.canHo.maCanHo));
  fees.forEach((r) => add("khoan_thu", r.id, r.tenKhoanThu));
  campaigns.forEach((r) => add("dot_dong_gop", r.id, r.tenDot));
  receipts.forEach((r) => add("phieu_thu", r.id, r.soPhieu, r.hoGiaDinh.canHo.maCanHo));
  return labels;
}

function labelOf(row: AuditLogRow, labels: Map<string, string>): string | null {
  if (row.tenBang === "phi_phai_nop") {
    const feeId = feeIdOf(row);
    return feeId === null ? null : (labels.get(labelKey("khoan_thu", feeId)) ?? null);
  }
  return row.banGhiId ? (labels.get(labelKey(row.tenBang, row.banGhiId)) ?? null) : null;
}

function toAuditLog(row: AuditLogRow, labels: Map<string, string>) {
  return {
    id: Number(row.id),
    userId: row.taiKhoanId ?? 0,
    username: row.taiKhoan?.tenDangNhap ?? "",
    action: row.hanhDong as AuditAction,
    entityType: row.tenBang,
    entityId: row.banGhiId ?? 0,
    entityLabel: labelOf(row, labels),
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
    ...(q.username ? { taiKhoan: { tenDangNhap: { contains: q.username, mode: "insensitive" } } } : {}),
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

  const labels = await entityLabels(rows);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map((r) => toAuditLog(r, labels)),
  };
}
