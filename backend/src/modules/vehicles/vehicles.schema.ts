import { z } from "zod";
import { boolQuery, dateString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

export const vehicleType = z.enum(["XE_MAY", "O_TO", "XE_DAP"]);
export type VehicleType = z.infer<typeof vehicleType>;

/** Chuẩn hóa biển số: viết hoa, chỉ giữ chữ và số ("29a 123.45" → "29A12345"). */
export const normalizePlate = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

export const plateNumber = z
  .string()
  .transform(normalizePlate)
  .pipe(
    z
      .string()
      .min(4, "Biển số phải có ít nhất 4 chữ hoặc số")
      .max(20, "Biển số tối đa 20 chữ hoặc số"),
  );

export const listVehiclesQuery = z.object({
  householdId: z.coerce.number().int().min(1).optional(),
  // true: đang gửi, false: đã hủy gửi, bỏ trống: tất cả
  active: boolQuery.optional(),
  vehicleType: vehicleType.optional(),
  // Tìm theo một phần biển số (cũng được chuẩn hóa)
  plateNumber: z.string().transform(normalizePlate).optional(),
  // Ô tìm chung: một phần biển số hoặc một phần mã căn hộ
  search: z.string().trim().max(50).optional(),
  ...pageQuery,
});

export const vehicleCreateBody = z
  .object({
    householdId: z.number().int().min(1),
    plateNumber,
    vehicleType,
    registeredAt: dateString.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const vehicleCancelBody = z
  .object({
    cancelledAt: dateString.optional(),
  })
  .strict();
