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
