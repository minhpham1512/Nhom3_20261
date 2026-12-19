import { z } from "zod";
import { dateString } from "../../lib/schemas.js";
import { pageQuery } from "../../lib/pagination.js";

/* ---------- Trường dùng chung cho hộ và nhân khẩu ---------- */

export const gender = z.enum(["Nam", "Nữ", "Khác"]);

// CCCD 12 số hoặc CMND cũ 9 số (swagger: IdentityNumber).
export const identityNumber = z
  .string()
  .trim()
  .regex(/^(\d{9}|\d{12})$/, "CCCD phải gồm 12 chữ số (hoặc CMND 9 chữ số).");

export const fullName = z
  .string()
  .trim()
  .min(1, "Họ tên không được để trống.")
  .max(100, "Họ tên tối đa 100 ký tự.");

export const relationshipToHead = z
  .string()
  .trim()
  .min(1, "Quan hệ với chủ hộ không được để trống.")
  .max(50, "Quan hệ với chủ hộ tối đa 50 ký tự.");

// Mã căn hộ lưu chữ in hoa (12a05 và 12A05 là một căn).
export const apartmentCode = z
  .string()
  .trim()
  .min(1, "Mã căn hộ không được để trống.")
  .max(20, "Mã căn hộ tối đa 20 ký tự.")
  .transform((s) => s.toUpperCase());

// Cột dien_tich là NUMERIC(8, 2).
export const areaM2 = z
  .number()
  .positive("Diện tích phải lớn hơn 0.")
  .max(999999.99, "Diện tích quá lớn.")
  // So với sai số nhỏ: 72.55 * 100 = 7254.999… trong số thực dấu phẩy động.
  .refine((n) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6, "Diện tích tối đa 2 chữ số thập phân.");

/* ---------- Hộ gia đình ---------- */

export const householdStatusFilter = z.enum(["DANG_O", "DA_CHUYEN_DI", "ALL"]);

export const listHouseholdsQuery = z.object({
  ...pageQuery,
  q: z.string().trim().max(100).optional(),
  apartmentCode: z.string().trim().max(20).optional(),
  status: householdStatusFilter.default("DANG_O"),
});

export const headMemberBody = z
  .object({
    fullName,
    dateOfBirth: dateString,
    gender,
    identityNumber: identityNumber.optional(),
  })
  .strict();

export const householdCreateBody = z
  .object({
    apartmentCode,
    areaM2,
    headMember: headMemberBody,
    moveInDate: dateString,
  })
  .strict();

export const householdUpdateBody = z
  .object({ areaM2, moveInDate: dateString })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, "Cần gửi ít nhất một trường.");

/* ---------- Nhân khẩu ---------- */

export const registrationEvent = z
  .object({
    eventType: z.enum(["SINH_MOI", "CHUYEN_DEN"]),
    eventDate: dateString,
    note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự.").optional(),
  })
  .strict();

export const memberCreateBody = z
  .object({
    fullName,
    dateOfBirth: dateString,
    gender,
    identityNumber: identityNumber.optional(),
    relationshipToHead,
    registrationEvent: registrationEvent.optional(),
  })
  .strict();

export const memberUpdateBody = z
  .object({
    fullName,
    dateOfBirth: dateString,
    gender,
    // null = xóa CCCD (chỉ hợp lệ với người dưới 14 tuổi)
    identityNumber: identityNumber.nullable(),
    relationshipToHead,
  })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, "Cần gửi ít nhất một trường.");
