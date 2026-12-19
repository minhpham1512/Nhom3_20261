import { prisma } from "../../lib/db.js";
import { toDateOnly } from "../../lib/dates.js";
import type { Role } from "../../middleware/auth.js";
import {
  RESIDING_STATUSES,
  refreshResidenceStatuses,
  toMember,
} from "../households/households.service.js";
import type { SearchQuery } from "./search.schema.js";

/** Mẫu ILIKE "chứa chuỗi": thoát các ký tự đặc biệt của LIKE trong từ khóa người dùng gõ. */
const containsPattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** "001234567890" → "********7890": kế toán chỉ thấy 4 số cuối (US23). */
const maskIdentity = (id: string | null) => (id ? `${"*".repeat(id.length - 4)}${id.slice(-4)}` : null);

/**
 * Hộ khớp theo mã căn, mã hộ khẩu hoặc tên chủ hộ (không dấu, không phân biệt hoa/thường).
 * Hộ đang ở xếp trước, sau đó theo mã căn.
 */
async function matchHouseholdIds(q: string): Promise<number[]> {
  const pattern = containsPattern(q);
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT h.id
    FROM ho_gia_dinh h
    JOIN can_ho c ON c.id = h.can_ho_id
    LEFT JOIN nhan_khau n ON n.ho_gia_dinh_id = h.id AND n.is_chu_ho
    WHERE c.ma_can_ho ILIKE ${pattern}
       OR h.ma_ho_khau ILIKE ${pattern}
       OR public.immutable_unaccent(n.ho_ten) ILIKE public.immutable_unaccent(${pattern})
    ORDER BY (h.trang_thai = 'DANG_O') DESC, c.ma_can_ho, h.id`;
  return rows.map((r) => r.id);
}

/**
 * Nhân khẩu khớp theo tên (một phần, không dấu) hoặc CCCD.
 * Kế toán chỉ thấy CCCD đã che nên chỉ được tìm theo CCCD đầy đủ: tìm một phần sẽ cho phép
 * dò từng chữ số để đoán ra số bị che.
 */
async function matchMemberIds(q: string, role: Role): Promise<number[]> {
  const pattern = containsPattern(q);
  const digits = /^\d+$/.test(q);
  const identityPattern = !digits ? null : role === "KE_TOAN" ? q : pattern;
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT n.id
    FROM nhan_khau n
    WHERE public.immutable_unaccent(n.ho_ten) ILIKE public.immutable_unaccent(${pattern})
       OR (${identityPattern}::text IS NOT NULL AND n.so_cccd LIKE ${identityPattern})
    ORDER BY (n.trang_thai = ANY(${RESIDING_STATUSES})) DESC, public.immutable_unaccent(n.ho_ten), n.id`;
  return rows.map((r) => r.id);
}

async function householdResults(ids: number[]) {
  if (ids.length === 0) return [];
  const rows = await prisma.hoGiaDinh.findMany({
    where: { id: { in: ids } },
    include: { canHo: true, nhanKhau: { where: { isChuHo: true }, select: { id: true, hoTen: true } } },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id)!;
    const head = row.nhanKhau[0];
    return {
      resultType: "HOUSEHOLD" as const,
      id: row.id,
      apartmentCode: row.canHo.maCanHo,
      areaM2: Number(row.canHo.dienTich),
      headOfHouseholdName: head?.hoTen,
      headMemberId: head?.id ?? null,
      moveInDate: toDateOnly(row.ngayChuyenDen),
      status: row.trangThai as "DANG_O" | "DA_CHUYEN_DI",
    };
  });
}

async function memberResults(ids: number[], role: Role) {
  if (ids.length === 0) return [];
  const rows = await prisma.nhanKhau.findMany({
    where: { id: { in: ids } },
    include: { hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } } },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => {
    const row = byId.get(id)!;
    const member = { resultType: "MEMBER" as const, ...toMember(row), apartmentCode: row.hoGiaDinh.canHo.maCanHo };
    if (role !== "KE_TOAN") return member;
    // Kế toán: chỉ thông tin định danh tối thiểu để tìm hộ thu phí (không ngày sinh, CCCD che).
    const { dateOfBirth: _dob, ...minimal } = member;
    return { ...minimal, identityNumber: maskIdentity(row.soCccd) };
  });
}

/**
 * US23: tìm hộ và nhân khẩu. Với type = ALL, kết quả hộ đứng trước rồi đến nhân khẩu;
 * phân trang trên danh sách ghép đó. Quy mô ~2.000 nhân khẩu nên lấy toàn bộ id khớp rồi cắt trang.
 */
export async function search(q: SearchQuery, role: Role) {
  await refreshResidenceStatuses();
  const [householdIds, memberIds] = await Promise.all([
    q.type === "MEMBER" ? [] : matchHouseholdIds(q.q),
    q.type === "HOUSEHOLD" ? [] : matchMemberIds(q.q, role),
  ]);

  const start = (q.page - 1) * q.pageSize;
  const end = start + q.pageSize;
  const pageHouseholds = householdIds.slice(start, end);
  const pageMembers = memberIds.slice(
    Math.max(0, start - householdIds.length),
    Math.max(0, end - householdIds.length),
  );

  const [households, members] = await Promise.all([
    householdResults(pageHouseholds),
    memberResults(pageMembers, role),
  ]);
  return {
    page: q.page,
    pageSize: q.pageSize,
    total: householdIds.length + memberIds.length,
    items: [...households, ...members],
  };
}
