import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { lastDayOfMonth, parseDateOnly, toDateOnly } from "../../lib/dates.js";
import { dueInclude, dueStatusOf, existingUserId, toDue } from "../dues/dues.service.js";
import type { listUtilityChargesQuery, utilityChargesBody, utilityDueDateBody } from "./utilities.schema.js";

const fieldError = (field: string, message: string) =>
  new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", { fields: [{ field, message }] });

const dueHasPayments = (apartmentCode: string, feeName: string) =>
  new AppError(
    409,
    "DUE_HAS_PAYMENTS",
    `Căn ${apartmentCode} đã nộp một phần ${feeName.toLowerCase()} kỳ này, không thể sửa số tiền. Hủy phiếu thu trước nếu cần sửa.`,
    { apartmentCode },
  );

/** Hộ được nhập tiền ở kỳ: đang ở và đã chuyển đến trước hoặc trong kỳ (giống lập danh sách phải nộp). */
const householdsOfMonth = (month: string): Prisma.HoGiaDinhWhereInput => ({
  trangThai: "DANG_O",
  ngayChuyenDen: { lte: parseDateOnly(lastDayOfMonth(month)) },
});

/* ---------- Bảng nhập tiền theo kỳ (US30) ---------- */

/**
 * Bảng hộ × khoản NHAP_TAY của một kỳ: số tiền đã nhập (nếu có) và ô nào đã khóa vì hộ đã nộp tiền.
 * Cột gồm các khoản NHAP_TAY đang hoạt động, cộng khoản đã ngừng nhưng có số liệu ở kỳ này.
 */
export async function listUtilityCharges(q: z.infer<typeof listUtilityChargesQuery>) {
  const fees = await prisma.khoanThu.findMany({
    where: {
      loaiKhoanThu: "BAT_BUOC",
      cachTinh: "NHAP_TAY",
      OR: [{ trangThai: "HOAT_DONG" }, { phiPhaiNop: { some: { kyThu: q.month } } }],
    },
    select: { id: true, tenKhoanThu: true, trangThai: true },
    orderBy: { id: "asc" },
  });

  const where: Prisma.HoGiaDinhWhereInput = {
    ...householdsOfMonth(q.month),
    ...(q.apartmentCode ? { canHo: { maCanHo: { contains: q.apartmentCode, mode: "insensitive" } } } : {}),
  };
  const [total, households] = await Promise.all([
    prisma.hoGiaDinh.count({ where }),
    prisma.hoGiaDinh.findMany({
      where,
      select: {
        id: true,
        canHo: { select: { maCanHo: true } },
        nhanKhau: { where: { isChuHo: true }, select: { hoTen: true } },
      },
      orderBy: [{ canHo: { maCanHo: "asc" } }, { id: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);

  const dues = await prisma.phiPhaiNop.findMany({
    where: {
      kyThu: q.month,
      khoanThuId: { in: fees.map((f) => f.id) },
      hoGiaDinhId: { in: households.map((h) => h.id) },
    },
  });
  const dueOf = new Map(dues.map((d) => [`${d.hoGiaDinhId}:${d.khoanThuId}`, d]));

  return {
    month: q.month,
    fees: fees.map((f) => ({ id: f.id, name: f.tenKhoanThu, active: f.trangThai === "HOAT_DONG" })),
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: households.map((h) => ({
      householdId: h.id,
      apartmentCode: h.canHo.maCanHo,
      headOfHouseholdName: h.nhanKhau[0]?.hoTen ?? null,
      charges: fees.map((f) => {
        const d = dueOf.get(`${h.id}:${f.id}`);
        return {
          feeId: f.id,
          dueId: d?.id ?? null,
          amount: d ? Number(d.soTienPhaiNop) : null,
          amountPaid: d ? Number(d.soTienDaNop) : 0,
          // 0 đồng (dòng giữ lại vì có phiếu thu đã hủy) không phải là "đã nộp"
          status: d && d.soTienPhaiNop > 0n ? (d.trangThai as "CHUA_NOP" | "NOP_THIEU" | "DA_NOP") : null,
          dueDate: d?.hanNop ? toDateOnly(d.hanNop) : null,
          // Đã có người nộp tiền thì không sửa được số tiền nữa
          locked: d ? d.soTienDaNop > 0n : false,
        };
      }),
    })),
  };
}

/* ---------- Nhập / sửa số tiền (US30) ---------- */

export async function saveUtilityCharges(body: z.infer<typeof utilityChargesBody>, userId: number | null) {
  const fee = await prisma.khoanThu.findFirst({
    where: { id: body.feeId, loaiKhoanThu: "BAT_BUOC" },
    select: { id: true, tenKhoanThu: true, cachTinh: true, trangThai: true },
  });
  if (!fee) throw notFound("khoản thu");
  if (fee.cachTinh !== "NHAP_TAY") {
    throw fieldError("feeId", "Chỉ nhập số tiền cho khoản thu tính theo cách nhập tay (điện, nước, internet...).");
  }
  if (fee.trangThai !== "HOAT_DONG") throw fieldError("feeId", "Khoản thu đã ngừng áp dụng.");

  const ids = body.items.map((i) => i.householdId);
  const households = await prisma.hoGiaDinh.findMany({
    where: { id: { in: ids }, ...householdsOfMonth(body.month) },
    select: { id: true, canHo: { select: { maCanHo: true } } },
  });
  const apartmentOf = new Map(households.map((h) => [h.id, h.canHo.maCanHo]));
  body.items.forEach((item, i) => {
    if (!apartmentOf.has(item.householdId)) {
      throw fieldError(
        `items.${i}.householdId`,
        `Hộ #${item.householdId} không tồn tại, đã chuyển đi hoặc chuyển đến sau kỳ ${body.month}.`,
      );
    }
  });

  const dueDate = body.dueDate ? parseDateOnly(body.dueDate) : undefined;
  const actor = await existingUserId(userId);

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.phiPhaiNop.findMany({
      where: { kyThu: body.month, khoanThuId: fee.id, hoGiaDinhId: { in: ids } },
    });
    const existingOf = new Map(existing.map((d) => [d.hoGiaDinhId, d]));
    const changedIds: number[] = [];
    const deletedIds: number[] = [];
    let createdCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;

    for (const item of body.items) {
      const amount = BigInt(item.amount);
      const due = existingOf.get(item.householdId);
      if (!due) {
        // Hộ không dùng dịch vụ (0 đồng) thì không tạo dòng phải nộp
        if (amount === 0n) {
          unchangedCount++;
          continue;
        }
        const created = await tx.phiPhaiNop.create({
          data: {
            hoGiaDinhId: item.householdId,
            khoanThuId: fee.id,
            kyThu: body.month,
            soTienPhaiNop: amount,
            donGia: 0n, // khoản nhập tay không có đơn giá
            trangThai: dueStatusOf(amount, 0n),
            hanNop: dueDate ?? null,
          },
          select: { id: true },
        });
        changedIds.push(created.id);
        createdCount++;
        continue;
      }
      // Xóa trắng ô đã nhập: bỏ hẳn khoản phải nộp, nếu để lại 0 đồng thì hộ sẽ thành "đã nộp".
      // Khoản từng có phiếu thu (đã hủy) thì phải giữ dòng để phiếu cũ còn tra cứu được, chỉ sửa về 0.
      if (amount === 0n && due.soTienDaNop === 0n) {
        const { count } = await tx.phiPhaiNop.deleteMany({
          where: { id: due.id, soTienDaNop: 0n, chiTietPhieuThu: { none: {} } },
        });
        if (count > 0) {
          deletedIds.push(due.id);
          continue;
        }
      }
      const sameDueDate = dueDate === undefined || due.hanNop?.getTime() === dueDate.getTime();
      if (due.soTienPhaiNop === amount && sameDueDate) {
        unchangedCount++;
        continue;
      }
      if (due.soTienDaNop > 0n) {
        if (due.soTienPhaiNop !== amount) throw dueHasPayments(apartmentOf.get(item.householdId)!, fee.tenKhoanThu);
        // Đã nộp tiền: chỉ cập nhật hạn nộp
        await tx.phiPhaiNop.update({ where: { id: due.id }, data: { hanNop: dueDate } });
      } else {
        // Điều kiện so_tien_da_nop = 0 chặn trường hợp vừa có người thu tiền trong lúc đang sửa
        const { count } = await tx.phiPhaiNop.updateMany({
          where: { id: due.id, soTienDaNop: 0n },
          data: { soTienPhaiNop: amount, donGia: 0n, trangThai: dueStatusOf(amount, 0n), hanNop: dueDate },
        });
        if (count === 0) throw dueHasPayments(apartmentOf.get(item.householdId)!, fee.tenKhoanThu);
      }
      changedIds.push(due.id);
      updatedCount++;
    }

    const touchedIds = [...changedIds, ...deletedIds];
    if (touchedIds.length > 0) {
      await recordAuditLog(
        {
          taiKhoanId: actor,
          // Cả lần lưu chỉ thêm hoặc chỉ xóa thì ghi đúng hành động đó, còn lại là cập nhật
          hanhDong:
            createdCount === touchedIds.length ? "CREATE" : deletedIds.length === touchedIds.length ? "DELETE" : "UPDATE",
          tenBang: "phi_phai_nop",
          duLieuCu: existing
            .filter((d) => touchedIds.includes(d.id))
            .map((d) => ({ householdId: d.hoGiaDinhId, amount: Number(d.soTienPhaiNop) })),
          duLieuMoi: {
            month: body.month,
            feeId: fee.id,
            createdCount,
            updatedCount,
            deletedCount: deletedIds.length,
            items: body.items.filter((i) => {
              const d = existingOf.get(i.householdId);
              return d ? touchedIds.includes(d.id) : i.amount > 0;
            }),
          },
        },
        tx,
      );
    }
    return { changedIds, createdCount, updatedCount, deletedCount: deletedIds.length, unchangedCount };
  });

  const items = await prisma.phiPhaiNop.findMany({
    where: { id: { in: result.changedIds } },
    include: dueInclude,
    orderBy: [{ hoGiaDinhId: "asc" }],
  });
  return {
    month: body.month,
    feeId: fee.id,
    createdCount: result.createdCount,
    updatedCount: result.updatedCount,
    deletedCount: result.deletedCount,
    unchangedCount: result.unchangedCount,
    items: items.map(toDue),
  };
}

/* ---------- Chỉ đổi hạn nộp (US30) ---------- */

/** Đổi hạn nộp các khoản NHAP_TAY đã nhập của một kỳ, không đụng tới số tiền; khoản đã nộp đủ thì giữ nguyên. */
export async function changeUtilityDueDate(body: z.infer<typeof utilityDueDateBody>, userId: number | null) {
  if (body.feeId !== undefined) {
    const fee = await prisma.khoanThu.findFirst({
      where: { id: body.feeId, loaiKhoanThu: "BAT_BUOC" },
      select: { cachTinh: true },
    });
    if (!fee) throw notFound("khoản thu");
    if (fee.cachTinh !== "NHAP_TAY") {
      throw fieldError("feeId", "Chỉ đổi hạn nộp cho khoản thu tính theo cách nhập tay (điện, nước, internet...).");
    }
  }
  const dueDate = parseDateOnly(body.dueDate);
  const actor = await existingUserId(userId);

  const updatedCount = await prisma.$transaction(async (tx) => {
    const { count } = await tx.phiPhaiNop.updateMany({
      where: {
        kyThu: body.month,
        khoanThu: { loaiKhoanThu: "BAT_BUOC", cachTinh: "NHAP_TAY" },
        ...(body.feeId !== undefined ? { khoanThuId: body.feeId } : {}),
        trangThai: { in: ["CHUA_NOP", "NOP_THIEU"] },
        OR: [{ hanNop: null }, { hanNop: { not: dueDate } }],
      },
      data: { hanNop: dueDate },
    });
    if (count > 0) {
      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "UPDATE",
          tenBang: "phi_phai_nop",
          duLieuMoi: { month: body.month, feeId: body.feeId ?? null, dueDate: body.dueDate, updatedCount: count },
        },
        tx,
      );
    }
    return count;
  });
  return { month: body.month, dueDate: body.dueDate, updatedCount };
}
