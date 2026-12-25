import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { parseDateOnly, today, toDateOnly } from "../../lib/dates.js";
import { existingUserId, fieldError } from "../households/households.service.js";
import { normalizePlate, type listVehiclesQuery, type vehicleCancelBody, type vehicleCreateBody, type VehicleType } from "./vehicles.schema.js";

/* ---------- Chuyển dòng DB thành dạng API (doc/swagger.yaml) ---------- */

const vehicleInclude = {
  hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } },
} as const;
type VehicleRow = Prisma.PhuongTienGetPayload<{ include: typeof vehicleInclude }>;

export function toVehicle(row: VehicleRow) {
  return {
    id: row.id,
    householdId: row.hoGiaDinhId,
    apartmentCode: row.hoGiaDinh.canHo.maCanHo,
    plateNumber: row.bienSo,
    vehicleType: row.loaiXe as VehicleType,
    registeredAt: toDateOnly(row.ngayDangKy),
    cancelledAt: row.ngayHuy ? toDateOnly(row.ngayHuy) : null,
    note: row.ghiChu ?? null,
    active: row.ngayHuy === null,
  };
}

const plateExists = () =>
  new AppError(409, "PLATE_NUMBER_EXISTS", "Biển số này đang được đăng ký gửi trong chung cư.");

/** Hai request cùng lúc vượt qua bước kiểm tra: partial unique index chặn, đổi thành mã lỗi swagger. */
function mapPlateViolation(err: unknown): never {
  const e = err as { code?: string; meta?: unknown; message?: string };
  if (e?.code === "P2002") {
    const detail = `${JSON.stringify(e.meta ?? {})} ${e.message ?? ""}`;
    if (detail.includes("uq_phuong_tien_bien_so_dang_gui") || detail.includes("bienSo")) throw plateExists();
  }
  throw err;
}

/* ---------- Tra cứu ---------- */

/** Khớp một phần biển số (đã chuẩn hóa) hoặc một phần mã căn hộ. */
function matchPlateOrApartment(search: string): Prisma.PhuongTienWhereInput[] {
  const plate = normalizePlate(search);
  return [
    { hoGiaDinh: { canHo: { maCanHo: { contains: search, mode: "insensitive" } } } },
    // Chuỗi chỉ gồm dấu ("-", ".") chuẩn hóa thành rỗng, sẽ khớp mọi xe nếu không bỏ qua
    ...(plate ? [{ bienSo: { contains: plate } }] : []),
  ];
}

export async function listVehicles(q: z.infer<typeof listVehiclesQuery>) {
  const where: Prisma.PhuongTienWhereInput = {
    ...(q.householdId ? { hoGiaDinhId: q.householdId } : {}),
    ...(q.active === undefined ? {} : q.active ? { ngayHuy: null } : { ngayHuy: { not: null } }),
    ...(q.vehicleType ? { loaiXe: q.vehicleType } : {}),
    ...(q.plateNumber ? { bienSo: { contains: q.plateNumber } } : {}),
    ...(q.search ? { OR: matchPlateOrApartment(q.search) } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.phuongTien.count({ where }),
    prisma.phuongTien.findMany({
      where,
      include: vehicleInclude,
      // Xe đang gửi trước, rồi theo căn hộ
      orderBy: [{ ngayHuy: { sort: "desc", nulls: "first" } }, { hoGiaDinh: { canHo: { maCanHo: "asc" } } }, { id: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toVehicle) };
}

/* ---------- Đăng ký gửi xe (US28) ---------- */

export async function registerVehicle(body: z.infer<typeof vehicleCreateBody>, userId: number | null) {
  const registeredAt = body.registeredAt ?? today();
  const actor = await existingUserId(userId);

  const row = await prisma
    .$transaction(async (tx) => {
      const household = await tx.hoGiaDinh.findUnique({
        where: { id: body.householdId },
        select: { trangThai: true, ngayChuyenDen: true },
      });
      if (!household) throw notFound("hộ gia đình");
      if (household.trangThai !== "DANG_O") {
        throw fieldError("householdId", "Hộ đã chuyển đi, không thể đăng ký gửi xe.");
      }
      if (registeredAt < toDateOnly(household.ngayChuyenDen)) {
        throw fieldError("registeredAt", "Ngày đăng ký không được trước ngày hộ chuyển đến.");
      }
      const dup = await tx.phuongTien.findFirst({
        where: { bienSo: body.plateNumber, ngayHuy: null },
        select: { id: true },
      });
      if (dup) throw plateExists();

      const created = await tx.phuongTien.create({
        data: {
          hoGiaDinhId: body.householdId,
          bienSo: body.plateNumber,
          loaiXe: body.vehicleType,
          ngayDangKy: parseDateOnly(registeredAt),
          ghiChu: body.note || null,
        },
        include: vehicleInclude,
      });
      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "CREATE",
          tenBang: "phuong_tien",
          banGhiId: created.id,
          duLieuMoi: toVehicle(created),
        },
        tx,
      );
      return created;
    })
    .catch(mapPlateViolation);
  return toVehicle(row);
}

/* ---------- Hủy gửi xe (US28) ---------- */

export async function cancelVehicle(id: number, body: z.infer<typeof vehicleCancelBody>, userId: number | null) {
  const cancelledAt = body.cancelledAt ?? today();
  const actor = await existingUserId(userId);

  const row = await prisma.$transaction(async (tx) => {
    const existing = await tx.phuongTien.findUnique({ where: { id }, include: vehicleInclude });
    if (!existing) throw notFound("xe");
    if (existing.ngayHuy) {
      throw new AppError(409, "VEHICLE_ALREADY_CANCELLED", "Xe này đã được hủy gửi trước đó.");
    }
    if (cancelledAt < toDateOnly(existing.ngayDangKy)) {
      throw fieldError("cancelledAt", "Ngày hủy không được trước ngày đăng ký gửi xe.");
    }
    const updated = await tx.phuongTien.update({
      where: { id },
      data: { ngayHuy: parseDateOnly(cancelledAt) },
      include: vehicleInclude,
    });
    await recordAuditLog(
      {
        taiKhoanId: actor,
        hanhDong: "CANCEL",
        tenBang: "phuong_tien",
        banGhiId: id,
        duLieuCu: toVehicle(existing),
        duLieuMoi: toVehicle(updated),
      },
      tx,
    );
    return updated;
  });
  return toVehicle(row);
}

