import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { parseDateOnly, today, toDateOnly } from "../../lib/dates.js";
import { UNIT_OF, type CalculationMethod, type feeCreateBody, type feeUpdateBody } from "./fees.schema.js";
import type { VehicleType } from "../vehicles/vehicles.schema.js";

// Khung giá hợp lệ của phí dịch vụ (VND/m²/tháng) — ngoài khung chỉ cảnh báo, không chặn.
const SERVICE_FEE_MIN = 2500;
const SERVICE_FEE_MAX = 16500;

type FeeRow = Prisma.KhoanThuGetPayload<{ include: { lichSuDonGia: true } }>;
const withPrices = { lichSuDonGia: true } as const;

// Đơn giá đang áp dụng = mốc có ngày hiệu lực lớn nhất không vượt quá hôm nay.
function pickApplied<T extends { ngayHieuLuc: Date }>(prices: T[]) {
  const now = today();
  return prices
    .filter((p) => toDateOnly(p.ngayHieuLuc) <= now)
    .sort((a, b) => b.ngayHieuLuc.getTime() - a.ngayHieuLuc.getTime())[0];
}

function currentPrice(row: FeeRow) {
  const applied = pickApplied(row.lichSuDonGia);
  return applied
    ? { unitPrice: Number(applied.donGia), effectiveFrom: toDateOnly(applied.ngayHieuLuc) }
    : { unitPrice: Number(row.donGia), effectiveFrom: toDateOnly(row.ngayApDung) };
}

function toFee(row: FeeRow) {
  return {
    id: row.id,
    name: row.tenKhoanThu,
    type: "BAT_BUOC" as const,
    category: row.phanLoai as "SERVICE_FEE" | "OTHER",
    calculationMethod: row.cachTinh as CalculationMethod,
    vehicleType: (row.loaiXe as VehicleType | null) ?? null,
    ...currentPrice(row),
    unit: UNIT_OF[row.cachTinh as CalculationMethod],
    billingCycle: "MONTHLY" as const,
    status: row.trangThai as "HOAT_DONG" | "NGUNG_AP_DUNG",
  };
}

async function findFee(id: number) {
  const row = await prisma.khoanThu.findFirst({
    where: { id, loaiKhoanThu: "BAT_BUOC" },
    include: withPrices,
  });
  if (!row) throw notFound("khoản thu");
  return row;
}

async function assertNameFree(name: string, exceptId?: number) {
  const dup = await prisma.khoanThu.findFirst({
    where: {
      loaiKhoanThu: "BAT_BUOC",
      tenKhoanThu: { equals: name, mode: "insensitive" },
      trangThai: "HOAT_DONG",
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  if (dup) throw new AppError(409, "FEE_NAME_EXISTS", "Tên khoản thu đã tồn tại.");
}

/** Mỗi loại xe chỉ có một khoản phí gửi xe đang hoạt động, tránh tính phí một xe hai lần. */
async function assertVehicleFeeFree(vehicleType: string | null, exceptId?: number) {
  if (!vehicleType) return;
  const dup = await prisma.khoanThu.findFirst({
    where: {
      loaiKhoanThu: "BAT_BUOC",
      cachTinh: "THEO_SO_XE",
      loaiXe: vehicleType,
      trangThai: "HOAT_DONG",
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { tenKhoanThu: true },
  });
  if (dup) {
    throw new AppError(
      409,
      "VEHICLE_FEE_EXISTS",
      `Loại xe này đã có khoản phí gửi xe đang hoạt động ("${dup.tenKhoanThu}").`,
    );
  }
}

const fieldError = (field: string, message: string) =>
  new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", { fields: [{ field, message }] });

function assertPriceInRange(category: string, unitPrice: number, confirmed: boolean) {
  if (category !== "SERVICE_FEE" || confirmed) return;
  if (unitPrice < SERVICE_FEE_MIN || unitPrice > SERVICE_FEE_MAX) {
    throw new AppError(
      409,
      "PRICE_WARNING_CONFIRMATION_REQUIRED",
      "Đơn giá phí dịch vụ nằm ngoài khoảng 2.500–16.500 VND/m². Vui lòng xác nhận.",
      { minPrice: SERVICE_FEE_MIN, maxPrice: SERVICE_FEE_MAX },
    );
  }
}

/** Các trường của khoản thu được ghi vào nhật ký thao tác (US06). */
function auditView(row: FeeRow) {
  const { name, calculationMethod, vehicleType, unitPrice, effectiveFrom, status } = toFee(row);
  return { name, calculationMethod, vehicleType, unitPrice, effectiveFrom, status };
}

// Chỉ ghi người tạo khi tài khoản tồn tại, tránh lỗi khoá ngoại khi dùng X-Dev-User-Id tuỳ ý.
async function existingUserId(id: number | null) {
  if (!id) return null;
  return (await prisma.taiKhoan.findUnique({ where: { id }, select: { id: true } }))?.id ?? null;
}

export async function listFees(q: {
  status?: "HOAT_DONG" | "NGUNG_AP_DUNG";
  calculationMethod?: CalculationMethod;
  page: number;
  pageSize: number;
}) {
  const where: Prisma.KhoanThuWhereInput = {
    loaiKhoanThu: "BAT_BUOC",
    ...(q.status ? { trangThai: q.status } : {}),
    ...(q.calculationMethod ? { cachTinh: q.calculationMethod } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.khoanThu.count({ where }),
    prisma.khoanThu.findMany({
      where,
      include: withPrices,
      orderBy: { id: "asc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toFee) };
}

export async function getFee(id: number) {
  return toFee(await findFee(id));
}

export async function createFee(body: z.infer<typeof feeCreateBody>, userId: number | null) {
  // Khoản NHAP_TAY không có đơn giá: lưu 0, mốc giá đầu tiên chỉ đánh dấu ngày bắt đầu áp dụng.
  const unitPrice = body.unitPrice ?? 0;
  await assertNameFree(body.name);
  await assertVehicleFeeFree(body.vehicleType ?? null);
  assertPriceInRange(body.category, unitPrice, body.confirmPriceWarning);
  const creator = await existingUserId(userId);

  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.khoanThu.create({
      data: {
        tenKhoanThu: body.name,
        loaiKhoanThu: "BAT_BUOC",
        phanLoai: body.category,
        cachTinh: body.calculationMethod,
        loaiXe: body.vehicleType ?? null,
        donGia: unitPrice,
        donViTinh: UNIT_OF[body.calculationMethod],
        ngayApDung: parseDateOnly(body.effectiveFrom),
        lichSuDonGia: {
          create: {
            donGia: unitPrice,
            ngayHieuLuc: parseDateOnly(body.effectiveFrom),
            nguoiTaoId: creator,
          },
        },
      },
      include: withPrices,
    });
    await recordAuditLog(
      {
        taiKhoanId: creator,
        hanhDong: "CREATE",
        tenBang: "khoan_thu",
        banGhiId: created.id,
        duLieuMoi: auditView(created),
      },
      tx,
    );
    return created;
  });
  return toFee(row);
}

export async function updateFee(
  id: number,
  body: z.infer<typeof feeUpdateBody>,
  userId: number | null,
) {
  const fee = await findFee(id);

  if (body.name !== undefined && fee.trangThai === "HOAT_DONG") {
    await assertNameFree(body.name, id);
  }

  // Đổi cách tính / loại xe (NV5): chỉ khi khoản thu chưa lập kỳ phải nộp nào, để số tiền các kỳ
  // đã lập không mâu thuẫn với cách tính mới.
  const method = body.calculationMethod ?? (fee.cachTinh as CalculationMethod);
  const vehicle =
    body.vehicleType !== undefined
      ? body.vehicleType
      : body.calculationMethod && body.calculationMethod !== "THEO_SO_XE"
        ? null
        : fee.loaiXe;
  const methodChanged = method !== fee.cachTinh || vehicle !== fee.loaiXe;
  if (methodChanged) {
    if (method === "THEO_SO_XE" && !vehicle) throw fieldError("vehicleType", "Phí gửi xe phải chọn loại xe.");
    if (method !== "THEO_SO_XE" && vehicle) {
      throw fieldError("vehicleType", "Chỉ khoản tính theo số xe mới có loại xe.");
    }
    if (method !== "THEO_DIEN_TICH" && fee.phanLoai === "SERVICE_FEE") {
      throw fieldError("calculationMethod", "Phí dịch vụ (SERVICE_FEE) chỉ tính theo diện tích.");
    }
    if (await prisma.phiPhaiNop.findFirst({ where: { khoanThuId: id }, select: { id: true } })) {
      throw fieldError("calculationMethod", "Khoản thu đã lập danh sách phải nộp, không thể đổi cách tính.");
    }
    if (fee.trangThai === "HOAT_DONG") await assertVehicleFeeFree(vehicle, id);
  }
  if (body.unitPrice !== undefined && method === "NHAP_TAY") {
    throw fieldError("unitPrice", "Khoản nhập tay không có đơn giá; số tiền nhập theo từng hộ mỗi kỳ.");
  }

  const newPrice =
    body.unitPrice !== undefined && body.effectiveFrom !== undefined
      ? { unitPrice: body.unitPrice, effectiveFrom: body.effectiveFrom }
      : null;

  if (newPrice) {
    assertPriceInRange(fee.phanLoai, newPrice.unitPrice, body.confirmPriceWarning ?? false);
    // Không được đổi giá có hiệu lực trong kỳ đã lập danh sách phải nộp.
    const billed = await prisma.phiPhaiNop.findFirst({
      where: { khoanThuId: id, kyThu: { gte: newPrice.effectiveFrom.slice(0, 7) } },
      select: { kyThu: true },
    });
    if (billed) {
      throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", {
        fields: [
          {
            field: "effectiveFrom",
            message: `Kỳ ${billed.kyThu} đã lập danh sách phải nộp, hãy chọn ngày hiệu lực sau kỳ này.`,
          },
        ],
      });
    }
  }
  const actor = await existingUserId(userId);

  await prisma.$transaction(async (tx) => {
    if (body.name !== undefined) {
      await tx.khoanThu.update({ where: { id }, data: { tenKhoanThu: body.name } });
    }
    if (methodChanged) {
      await tx.khoanThu.update({
        where: { id },
        data: { cachTinh: method, loaiXe: vehicle, donViTinh: UNIT_OF[method] },
      });
    }
    if (newPrice) {
      const date = parseDateOnly(newPrice.effectiveFrom);
      await tx.lichSuDonGia.upsert({
        where: { khoanThuId_ngayHieuLuc: { khoanThuId: id, ngayHieuLuc: date } },
        create: { khoanThuId: id, donGia: newPrice.unitPrice, ngayHieuLuc: date, nguoiTaoId: actor },
        update: { donGia: newPrice.unitPrice, nguoiTaoId: actor },
      });
      // Giữ cột don_gia/ngay_ap_dung của khoan_thu đồng bộ với mốc đang áp dụng.
      const applied = pickApplied(await tx.lichSuDonGia.findMany({ where: { khoanThuId: id } }));
      if (applied) {
        await tx.khoanThu.update({
          where: { id },
          data: { donGia: applied.donGia, ngayApDung: applied.ngayHieuLuc },
        });
      }
    }
    // Giá mới thường có hiệu lực từ kỳ sau, nên ghi giá và ngày vừa đặt thay vì giá đang áp dụng.
    await recordAuditLog(
      {
        taiKhoanId: actor,
        hanhDong: "UPDATE",
        tenBang: "khoan_thu",
        banGhiId: id,
        duLieuCu: auditView(fee),
        duLieuMoi: {
          ...auditView(await tx.khoanThu.findUniqueOrThrow({ where: { id }, include: withPrices })),
          ...(newPrice ?? {}),
        },
      },
      tx,
    );
  });
  return getFee(id);
}

export async function listFeePrices(id: number) {
  await findFee(id);
  const rows = await prisma.lichSuDonGia.findMany({
    where: { khoanThuId: id },
    orderBy: { ngayHieuLuc: "desc" },
  });
  return rows.map((p) => ({
    id: p.id,
    feeId: p.khoanThuId,
    unitPrice: Number(p.donGia),
    effectiveFrom: toDateOnly(p.ngayHieuLuc),
    ...(p.nguoiTaoId ? { createdBy: p.nguoiTaoId } : {}),
    createdAt: p.ngayTao.toISOString(),
  }));
}

export async function updateFeeStatus(
  id: number,
  status: "HOAT_DONG" | "NGUNG_AP_DUNG",
  userId: number | null,
) {
  const fee = await findFee(id);
  if (status === "HOAT_DONG" && fee.trangThai !== "HOAT_DONG") {
    await assertNameFree(fee.tenKhoanThu, id);
    await assertVehicleFeeFree(fee.loaiXe, id);
  }
  if (status !== fee.trangThai) {
    const actor = await existingUserId(userId);
    await prisma.$transaction(async (tx) => {
      await tx.khoanThu.update({ where: { id }, data: { trangThai: status } });
      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "STATUS_CHANGE",
          tenBang: "khoan_thu",
          banGhiId: id,
          duLieuCu: { name: fee.tenKhoanThu, status: fee.trangThai },
          duLieuMoi: { name: fee.tenKhoanThu, status },
        },
        tx,
      );
    });
  }
  return getFee(id);
}
