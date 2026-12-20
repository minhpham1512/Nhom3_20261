import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";
import { passwordRule } from "../auth/auth.schema.js";

export const userRoleEnum = z.enum(["ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT", "CU_DAN"]);
export const userStatusEnum = z.enum(["ACTIVE", "INACTIVE"]);

/** Tài khoản CU_DAN phải gắn với một hộ; tài khoản nhân viên thì không. */
const householdMatchesRole = (b: { role: string; householdId?: number | undefined }, ctx: z.RefinementCtx) => {
  if (b.role === "CU_DAN" && b.householdId === undefined) {
    ctx.addIssue({ code: "custom", path: ["householdId"], message: "Tài khoản cư dân phải chọn hộ." });
  }
  if (b.role !== "CU_DAN" && b.householdId !== undefined) {
    ctx.addIssue({ code: "custom", path: ["householdId"], message: "Chỉ tài khoản cư dân mới gắn với hộ." });
  }
};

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
    householdId: z.number().int().min(1).optional(),
    phone: z.string().trim().max(15, "Số điện thoại tối đa 15 ký tự.").optional(),
    email: z
      .string()
      .trim()
      .max(100, "Email tối đa 100 ký tự.")
      .refine((v) => v === "" || z.string().email().safeParse(v).success, "Email không hợp lệ.")
      .optional(),
  })
  .strict()
  .superRefine(householdMatchesRole);

export const updateUserRoleBody = z
  .object({
    role: userRoleEnum,
    householdId: z.number().int().min(1).optional(),
  })
  .strict()
  .superRefine(householdMatchesRole);

export const updateUserStatusBody = z
  .object({
    status: userStatusEnum,
  })
  .strict();
