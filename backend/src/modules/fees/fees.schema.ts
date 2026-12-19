import { z } from "zod";
import { dateString, money } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";
import { vehicleType } from "../vehicles/vehicles.schema.js";

export const feeStatus = z.enum(["HOAT_DONG", "NGUNG_AP_DUNG"]);

/**
 * Cách tính số tiền phải nộp (NV5):
 *  THEO_DIEN_TICH: đơn giá (đ/m²/tháng) × diện tích căn
 *  THEO_SO_XE:     đơn giá (đ/xe/tháng) × số xe cùng loại đang gửi trong kỳ (US27, US29)
 *  NHAP_TAY:       kế toán nhập số tiền từng hộ qua /api/utility-charges (US30)
 */
export const calculationMethod = z.enum(["THEO_DIEN_TICH", "THEO_SO_XE", "NHAP_TAY"]);
export type CalculationMethod = z.infer<typeof calculationMethod>;

/** Đơn vị tính đi theo cách tính. */
export const UNIT_OF: Record<CalculationMethod, string> = {
  THEO_DIEN_TICH: "VND/m2/thang",
  THEO_SO_XE: "VND/xe/thang",
  NHAP_TAY: "VND/ho/thang",
};
export const feeUnit = z.enum(["VND/m2/thang", "VND/xe/thang", "VND/ho/thang"]);

export const listFeesQuery = z.object({
  status: feeStatus.optional(),
  calculationMethod: calculationMethod.optional(),
  ...pageQuery,
});

export const feeCreateBody = z
  .object({
    name: z.string().trim().min(1, "Tên khoản thu không được để trống").max(100),
    type: z.literal("BAT_BUOC"),
    category: z.enum(["SERVICE_FEE", "OTHER"]),
    calculationMethod: calculationMethod.default("THEO_DIEN_TICH"),
    vehicleType: vehicleType.optional(),
    // Khoản NHAP_TAY không có đơn giá: bỏ trống (hoặc 0)
    unitPrice: money.optional(),
    unit: feeUnit.optional(),
    billingCycle: z.literal("MONTHLY"),
    effectiveFrom: dateString,
    confirmPriceWarning: z.boolean().default(false),
  })
  .strict()
  .superRefine((b, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
    if (b.calculationMethod === "THEO_SO_XE" && !b.vehicleType) {
      issue("vehicleType", "Phí gửi xe phải chọn loại xe.");
    }
    if (b.calculationMethod !== "THEO_SO_XE" && b.vehicleType) {
      issue("vehicleType", "Chỉ khoản tính theo số xe mới có loại xe.");
    }
    if (b.calculationMethod !== "NHAP_TAY" && b.unitPrice === undefined) {
      issue("unitPrice", "Trường này là bắt buộc.");
    }
    if (b.calculationMethod === "NHAP_TAY" && b.unitPrice) {
      issue("unitPrice", "Khoản nhập tay không có đơn giá; số tiền nhập theo từng hộ mỗi kỳ.");
    }
    if (b.unit && b.unit !== UNIT_OF[b.calculationMethod]) {
      issue("unit", `Đơn vị của cách tính ${b.calculationMethod} là ${UNIT_OF[b.calculationMethod]}.`);
    }
    if (b.category === "SERVICE_FEE" && b.calculationMethod !== "THEO_DIEN_TICH") {
      issue("category", "Phí dịch vụ (SERVICE_FEE) chỉ tính theo diện tích.");
    }
  });

export const feeUpdateBody = z
  .object({
    name: z.string().trim().min(1, "Tên khoản thu không được để trống").max(100),
    unitPrice: money,
    effectiveFrom: dateString,
    confirmPriceWarning: z.boolean(),
    // Chỉ đổi được khi khoản thu chưa lập kỳ phải nộp nào (kiểm tra ở service)
    calculationMethod,
    vehicleType: vehicleType.nullable(),
  })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, "Cần gửi ít nhất một trường")
  .refine((b) => b.unitPrice === undefined || b.effectiveFrom !== undefined, {
    message: "effectiveFrom là bắt buộc khi đổi đơn giá",
    path: ["effectiveFrom"],
  });

export const feeStatusBody = z.object({ status: feeStatus }).strict();
