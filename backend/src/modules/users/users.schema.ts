import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";
import { passwordRule } from "../auth/auth.schema.js";

export const userRoleEnum = z.enum(["ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT"]);
export const userStatusEnum = z.enum(["ACTIVE", "INACTIVE"]);

export const listUsersQuery = z.object({
  ...pageQuery,
  status: userStatusEnum.optional(),
  role: userRoleEnum.optional(),
});

export const userCreateBody = z
  .object({
    fullName: z.string().trim().min(1, "Họ tên không được để trống.").max(100),
    username: z
      .string()
      .trim()
      .min(3, "Tên đăng nhập phải có tối thiểu 3 ký tự.")
      .max(50, "Tên đăng nhập tối đa 50 ký tự."),
    password: passwordRule,
    role: userRoleEnum,
    phone: z.string().trim().max(15, "Số điện thoại tối đa 15 ký tự.").optional(),
    email: z
      .string()
      .trim()
      .max(100, "Email tối đa 100 ký tự.")
      .refine((v) => v === "" || z.string().email().safeParse(v).success, "Email không hợp lệ.")
      .optional(),
  })
  .strict();

export const updateUserRoleBody = z
  .object({
    role: userRoleEnum,
  })
  .strict();

export const updateUserStatusBody = z
  .object({
    status: userStatusEnum,
  })
  .strict();
