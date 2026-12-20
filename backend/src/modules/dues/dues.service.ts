import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { lastDayOfMonth, parseDateOnly, toDateOnly } from "../../lib/dates.js";
import type { dueNotificationsBody, generateDuesBody, listDuesQuery } from "./dues.schema.js";

export type DueStatus = "CHUA_NOP" | "NOP_THIEU" | "DA_NOP";

// Số khoản mới lập trả kèm response; xem đầy đủ bằng GET /api/dues.
const MAX_ITEMS_IN_RESPONSE = 100;

/* ---------- Quy tắc tiền ---------- */

/** Trạng thái suy ra từ số đã nộp: dùng chung cho lúc lập, thu tiền và hủy phiếu. */
export function dueStatusOf(amountDue: bigint, amountPaid: bigint): DueStatus {
  if (amountPaid >= amountDue) return "DA_NOP";
  return amountPaid > 0n ? "NOP_THIEU" : "CHUA_NOP";
}

/**
 * Số tiền = đơn giá (đ/m²) × diện tích (m², 2 chữ số thập phân), làm tròn half-up về đồng.
 * Tính hoàn toàn bằng số nguyên (BigInt) để không bị sai số dấu phẩy động:
 * diện tích 72,35 m² → 7235 "phần trăm m²"; tiền = (đơn giá × 7235 + 50) / 100.
 */
export function computeAmount(unitPrice: bigint, area: Prisma.Decimal): bigint {
  const areaHundredths = BigInt(area.mul(100).toFixed(0));
  return (unitPrice * areaHundredths + 50n) / 100n;
}

/* ---------- Chuyển dòng DB thành dạng API (doc/swagger.yaml) ---------- */

export const dueInclude = {
  hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } },
  khoanThu: { select: { tenKhoanThu: true, cachTinh: true, loaiXe: true } },
} as const;
type DueRow = Prisma.PhiPhaiNopGetPayload<{ include: typeof dueInclude }>;

export function toDue(row: DueRow) {
  return {
    id: row.id,
    householdId: row.hoGiaDinhId,
    apartmentCode: row.hoGiaDinh.canHo.maCanHo,
    feeId: row.khoanThuId,
    feeName: row.khoanThu.tenKhoanThu,
    calculationMethod: row.khoanThu.cachTinh as "THEO_DIEN_TICH" | "THEO_SO_XE" | "NHAP_TAY",
    month: row.kyThu,
    areaM2: Number(row.dienTich),
    unitPrice: Number(row.donGia),
    // Số xe tính phí (chỉ với khoản THEO_SO_XE)
    quantity: row.soLuong,
    amountDue: Number(row.soTienPhaiNop),
    amountPaid: Number(row.soTienDaNop),
    amountRemaining: Number(row.soTienPhaiNop - row.soTienDaNop),
    dueDate: row.hanNop ? toDateOnly(row.hanNop) : null,
    status: row.trangThai as DueStatus,
  };
}

/* ---------- Tra cứu ---------- */

export async function listDues(q: z.infer<typeof listDuesQuery>) {
  const kyThu: Prisma.StringFilter | string | undefined = q.month
    ? q.month
    : q.fromMonth || q.toMonth
      ? { ...(q.fromMonth ? { gte: q.fromMonth } : {}), ...(q.toMonth ? { lte: q.toMonth } : {}) }
      : undefined;

  // outstandingOnly: chỉ khoản còn nợ; nếu kèm status thì phải là một trạng thái còn nợ.
  const trangThai: Prisma.StringFilter | string | undefined = q.outstandingOnly
    ? q.status
      ? q.status === "DA_NOP"
        ? { in: [] }
        : q.status
      : { in: ["CHUA_NOP", "NOP_THIEU"] }
    : q.status;

  const where: Prisma.PhiPhaiNopWhereInput = {
    ...(kyThu ? { kyThu } : {}),
    ...(q.householdId ? { hoGiaDinhId: q.householdId } : {}),
    ...(q.feeId ? { khoanThuId: q.feeId } : {}),
    ...(trangThai ? { trangThai } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.phiPhaiNop.count({ where }),
    prisma.phiPhaiNop.findMany({
      where,
      include: dueInclude,
      // Kỳ cũ trước để màn hình thu phí ưu tiên thu nợ tồn lâu nhất
      orderBy: [{ kyThu: q.outstandingOnly ? "asc" : "desc" }, { hoGiaDinhId: "asc" }, { khoanThuId: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toDue) };
}

export async function getDue(id: number) {
  const row = await prisma.phiPhaiNop.findUnique({ where: { id }, include: dueInclude });
  if (!row) throw notFound("khoản phải nộp");
  return toDue(row);
}

/* ---------- Lập danh sách phải nộp theo tháng (US17) ---------- */

/** Đơn giá áp dụng cho kỳ = mốc có ngày hiệu lực lớn nhất không vượt quá ngày đầu kỳ (đổi giá giữa tháng thì kỳ sau mới áp dụng). */
function priceForMonth(prices: { donGia: bigint; ngayHieuLuc: Date }[], firstDay: string) {
  return prices
    .filter((p) => toDateOnly(p.ngayHieuLuc) <= firstDay)
    .sort((a, b) => b.ngayHieuLuc.getTime() - a.ngayHieuLuc.getTime())[0]?.donGia;
}

export async function generateDues(body: z.infer<typeof generateDuesBody>, userId: number | null) {
  const firstDay = `${body.month}-01`;
  const lastDay = lastDayOfMonth(body.month);

  // Khoản NHAP_TAY (điện, nước, internet) không tự sinh: kế toán nhập qua /api/utility-charges (US30).
  const fees = await prisma.khoanThu.findMany({
    where: { loaiKhoanThu: "BAT_BUOC", trangThai: "HOAT_DONG", cachTinh: { in: ["THEO_DIEN_TICH", "THEO_SO_XE"] } },
    include: { lichSuDonGia: true },
    orderBy: { id: "asc" },
  });
  // Khoản mới tạo có mốc giá đầu tiên sau ngày đầu kỳ thì chưa thu ở kỳ này.
  const feePrices = fees.flatMap((f) => {
    const unitPrice = priceForMonth(f.lichSuDonGia, firstDay);
    return unitPrice === undefined ? [] : [{ feeId: f.id, method: f.cachTinh, vehicleType: f.loaiXe, unitPrice }];
  });
  if (feePrices.length === 0) {
    throw new AppError(
      409,
      "NO_ACTIVE_FEE",
      `Không có khoản thu bắt buộc nào đang hoạt động trong kỳ ${body.month}.`,
    );
  }

  // Hộ đang ở, chuyển đến trước hoặc trong kỳ (chuyển đến giữa tháng vẫn tính đủ tháng — quy tắc mặc định US17).
  const households = await prisma.hoGiaDinh.findMany({
    where: { trangThai: "DANG_O", ngayChuyenDen: { lte: parseDateOnly(lastDay) } },
    select: { id: true, canHo: { select: { dienTich: true } } },
    orderBy: { id: "asc" },
  });

  // US29: xe tính phí ở kỳ = xe đã đăng ký trước hoặc trong kỳ và chưa hủy trước ngày đầu kỳ
  // (gửi bất kỳ ngày nào trong tháng tính đủ tháng, giống quy tắc hộ chuyển đến giữa tháng).
  const vehicleTypes = [...new Set(feePrices.flatMap((f) => (f.vehicleType ? [f.vehicleType] : [])))];
  const vehicleCounts = new Map<string, number>(); // khóa `${hộ}:${loại xe}`
  if (vehicleTypes.length > 0) {
    const groups = await prisma.phuongTien.groupBy({
      // Kèm biển số: xe hủy rồi đăng ký lại trong kỳ có nhiều bản ghi nhưng chỉ tính một xe
      by: ["hoGiaDinhId", "loaiXe", "bienSo"],
      where: {
        loaiXe: { in: vehicleTypes },
        hoGiaDinhId: { in: households.map((h) => h.id) },
        ngayDangKy: { lte: parseDateOnly(lastDay) },
        OR: [{ ngayHuy: null }, { ngayHuy: { gte: parseDateOnly(firstDay) } }],
      },
    });
    for (const g of groups) {
      const key = `${g.hoGiaDinhId}:${g.loaiXe}`;
      vehicleCounts.set(key, (vehicleCounts.get(key) ?? 0) + 1);
    }
  }

  const dueDate = body.dueDate ? parseDateOnly(body.dueDate) : null;
  const candidates: Prisma.PhiPhaiNopCreateManyInput[] = households.flatMap((h) =>
    feePrices.flatMap((f): Prisma.PhiPhaiNopCreateManyInput[] => {
      const base = { hoGiaDinhId: h.id, khoanThuId: f.feeId, kyThu: body.month, donGia: f.unitPrice, hanNop: dueDate };
      if (f.method === "THEO_SO_XE") {
        const count = vehicleCounts.get(`${h.id}:${f.vehicleType}`) ?? 0;
        if (count === 0) return []; // hộ không gửi xe loại này thì không có dòng phải nộp
        const amount = f.unitPrice * BigInt(count);
        return [{ ...base, dienTich: 0, soLuong: count, soTienPhaiNop: amount, trangThai: dueStatusOf(amount, 0n) }];
      }
      const amount = computeAmount(f.unitPrice, h.canHo.dienTich);
      return [
        {
          ...base,
          dienTich: h.canHo.dienTich,
          soLuong: null,
          soTienPhaiNop: amount,
          // Căn diện tích 0 m² thì không phải nộp gì: coi như đã nộp đủ
          trangThai: dueStatusOf(amount, 0n),
        },
      ];
    }),
  );

  // skipDuplicates dựa vào ràng buộc unique_phi_ho_ky (hộ + khoản thu + kỳ): gọi lại cho cùng kỳ
  // chỉ tạo các khoản còn thiếu, kể cả khi hai người bấm "Lập danh sách" cùng lúc.
  const created = await prisma.$transaction(async (tx) => {
    const rows = await tx.phiPhaiNop.createManyAndReturn({
      data: candidates,
      skipDuplicates: true,
      select: { id: true },
    });
    if (rows.length > 0) {
      await recordAuditLog(
        {
          taiKhoanId: await existingUserId(userId, tx),
          hanhDong: "CREATE",
          tenBang: "phi_phai_nop",
          duLieuMoi: { month: body.month, dueDate: body.dueDate ?? null, createdCount: rows.length },
        },
        tx,
      );
    }
    return rows;
  });

  const items = await prisma.phiPhaiNop.findMany({
    where: { id: { in: created.slice(0, MAX_ITEMS_IN_RESPONSE).map((r) => r.id) } },
    include: dueInclude,
    orderBy: [{ hoGiaDinhId: "asc" }, { khoanThuId: "asc" }],
  });

  return {
    month: body.month,
    createdCount: created.length,
    skippedCount: candidates.length - created.length,
    items: items.map(toDue),
  };
}

/* ---------- Thông báo các khoản phải nộp (US17) ---------- */

export async function createDueNotifications(body: z.infer<typeof dueNotificationsBody>) {
  const ids = body.householdIds ? [...new Set(body.householdIds)] : undefined;
  if (ids && ids.length > 0) {
    const found = await prisma.hoGiaDinh.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw notFound("hộ gia đình");
  }

  const rows = await prisma.phiPhaiNop.findMany({
    where: { kyThu: body.month, ...(ids && ids.length > 0 ? { hoGiaDinhId: { in: ids } } : {}) },
    include: dueInclude,
    orderBy: [{ hoGiaDinhId: "asc" }, { khoanThuId: "asc" }],
  });

  // Gom các khoản theo hộ
  const byHousehold = new Map<number, DueRow[]>();
  for (const r of rows) {
    const list = byHousehold.get(r.hoGiaDinhId) ?? [];
    list.push(r);
    byHousehold.set(r.hoGiaDinhId, list);
  }

  const items = [...byHousehold.values()].map((dues) => {
    const first = dues[0]!;
    const dueDates = dues.flatMap((d) => (d.hanNop ? [toDateOnly(d.hanNop)] : [])).sort();
    return {
      householdId: first.hoGiaDinhId,
      apartmentCode: first.hoGiaDinh.canHo.maCanHo,
      month: body.month,
      items: dues.map((d) => ({ feeName: d.khoanThu.tenKhoanThu, amount: Number(d.soTienPhaiNop) })),
      totalAmount: dues.reduce((sum, d) => sum + Number(d.soTienPhaiNop), 0),
      // Nếu các khoản có hạn khác nhau, báo hạn sớm nhất
      dueDate: dueDates[0] ?? null,
    };
  });

  return { month: body.month, generatedCount: items.length, items };
}

/* ---------- Tiện ích ---------- */

// Chỉ ghi người thực hiện khi tài khoản tồn tại (X-Dev-User-Id có thể là id tùy ý).
export async function existingUserId(
  id: number | null,
  db: Prisma.TransactionClient | typeof prisma = prisma,
) {
  if (!id) return null;
  return (await db.taiKhoan.findUnique({ where: { id }, select: { id: true } }))?.id ?? null;
}
