import { z } from "zod";
import { parseDateOnly, toDateOnly } from "./dates.js";

// Ngày dạng YYYY-MM-DD và phải là ngày có thật (không nhận 2026-02-30).
export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD")
  .refine((s) => {
    // Tháng 13 hoặc chuỗi sai dạng cho Date không hợp lệ; toISOString() sẽ ném lỗi nên kiểm tra trước.
    const d = parseDateOnly(s);
    return !Number.isNaN(d.getTime()) && toDateOnly(d) === s;
  }, "Ngày không hợp lệ");

export const money = z.number().int("Đơn giá phải là số nguyên").min(0, "Đơn giá không được âm");

export const idParam = z.coerce.number().int().min(1);

// Kỳ thu dạng YYYY-MM, tháng 01–12 (khớp CHECK chk_ky_thu_dinh_dang trong CSDL).
export const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Kỳ thu phải có dạng YYYY-MM");

// Query boolean: chỉ nhận "true"/"false" (z.coerce.boolean() biến mọi chuỗi khác rỗng thành true).
export const boolQuery = z.enum(["true", "false"]).transform((v) => v === "true");
