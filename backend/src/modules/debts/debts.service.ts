import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import type { listDebtsQuery } from "./debts.schema.js";

/*
 * Theo dõi công nợ (US21).
 *
 * Nguồn dữ liệu là bảng phi_phai_nop:
 * - Chỉ khoản thu BẮT BUỘC mới được lập vào phi_phai_nop (US17), nên đóng góp tự nguyện
 *   không bao giờ xuất hiện ở đây.
 * - so_tien_da_nop được cộng khi lập phiếu thu và trừ lại khi hủy phiếu (receipts.service),
 *   nên phiếu đã hủy tự động không được tính vào số đã nộp.
 * Còn nợ = so_tien_phai_nop - so_tien_da_nop, với các khoản CHUA_NOP hoặc NOP_THIEU.
 */

type DebtQuery = z.infer<typeof listDebtsQuery>;

export function debtWhere(q: Pick<DebtQuery, "month" | "fromMonth" | "toMonth" | "householdId">) {
  const kyThu: Prisma.StringFilter | string | undefined = q.month
    ? q.month
    : q.fromMonth || q.toMonth
      ? { ...(q.fromMonth ? { gte: q.fromMonth } : {}), ...(q.toMonth ? { lte: q.toMonth } : {}) }
      : undefined;

  return {
    trangThai: { in: ["CHUA_NOP", "NOP_THIEU"] },
    ...(kyThu ? { kyThu } : {}),
    ...(q.householdId ? { hoGiaDinhId: q.householdId } : {}),
  } satisfies Prisma.PhiPhaiNopWhereInput;
}

export async function listDebts(q: DebtQuery) {
  const where = debtWhere(q);

  // Phân trang theo HỘ (mỗi phần tử của items là một hộ), không theo từng khoản.
  const [householdGroups, totals] = await Promise.all([
    prisma.phiPhaiNop.groupBy({ by: ["hoGiaDinhId"], where, orderBy: { hoGiaDinhId: "asc" } }),
    prisma.phiPhaiNop.aggregate({ where, _sum: { soTienPhaiNop: true, soTienDaNop: true } }),
  ]);
  const pageHouseholdIds = householdGroups
    .slice((q.page - 1) * q.pageSize, q.page * q.pageSize)
    .map((g) => g.hoGiaDinhId);

  const [households, dues] = await Promise.all([
    prisma.hoGiaDinh.findMany({
      where: { id: { in: pageHouseholdIds } },
      select: {
        id: true,
        canHo: { select: { maCanHo: true } },
        nhanKhau: { where: { isChuHo: true }, select: { hoTen: true }, take: 1 },
      },
    }),
    prisma.phiPhaiNop.findMany({
      where: { ...where, hoGiaDinhId: { in: pageHouseholdIds } },
      include: { khoanThu: { select: { tenKhoanThu: true } } },
      orderBy: [{ kyThu: "asc" }, { khoanThuId: "asc" }],
    }),
  ]);
  const householdById = new Map(households.map((h) => [h.id, h]));

  const items = pageHouseholdIds.map((householdId) => {
    const h = householdById.get(householdId)!;
    const debtItems = dues
      .filter((d) => d.hoGiaDinhId === householdId)
      .map((d) => ({
        feeId: d.khoanThuId,
        feeName: d.khoanThu.tenKhoanThu,
        month: d.kyThu,
        amountDue: Number(d.soTienPhaiNop),
        amountPaid: Number(d.soTienDaNop),
        amountRemaining: Number(d.soTienPhaiNop - d.soTienDaNop),
      }));
    return {
      householdId,
      apartmentCode: h.canHo.maCanHo,
      headOfHouseholdName: h.nhanKhau[0]?.hoTen ?? "",
      items: debtItems,
      totalRemaining: debtItems.reduce((sum, d) => sum + d.amountRemaining, 0),
    };
  });

  const due = totals._sum.soTienPhaiNop ?? 0n;
  const paid = totals._sum.soTienDaNop ?? 0n;
  return {
    page: q.page,
    pageSize: q.pageSize,
    total: householdGroups.length,
    month: q.month ?? null,
    fromMonth: q.fromMonth ?? null,
    toMonth: q.toMonth ?? null,
    grandTotalRemaining: Number(due - paid),
    items,
  };
}
