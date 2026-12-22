import { z } from "zod";
import { pageQuery } from "../../lib/pagination.js";
import { passwordRule } from "../auth/auth.schema.js";

export const userRoleEnum = z.enum(["ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT", "CU_DAN"]);
export const userStatusEnum = z.enum(["ACTIVE", "INACTIVE"]);

/** Tài khoản CU_DAN phải gắn với một hộ và một nhân khẩu thật trong hộ; tài khoản nhân viên thì không. */
const residentLinkMatchesRole = (
  b: { role: string; householdId?: number | undefined; memberId?: number | undefined },
  ctx: z.RefinementCtx,
) => {
  if (b.role === "CU_DAN") {
    if (b.householdId === undefined) {
      ctx.addIssue({ code: "custom", path: ["householdId"], message: "Tài khoản cư dân phải chọn hộ." });
    }
    if (b.memberId === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["memberId"],
        message: "Tài khoản cư dân phải chọn một nhân khẩu trong hộ.",
      });
    }
  } else {
    if (b.householdId !== undefined) {
      ctx.addIssue({ code: "custom", path: ["householdId"], message: "Chỉ tài khoản cư dân mới gắn với hộ." });
    }
    if (b.memberId !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["memberId"],
        message: "Chỉ tài khoản cư dân mới gắn với nhân khẩu.",
      });
    }
  }
};

export const listUsersQuery = z.object({
  ...pageQuery,
  status: userStatusEnum.optional(),
  role: userRoleEnum.optional(),
});

export const userCreateBody = z
  .object({
    // Với CU_DAN, họ tên được lấy tự động theo nhân khẩu đã chọn; các vai trò nhân viên bắt buộc nhập.
    fullName: z.string().trim().max(100, "Họ tên tối đa 100 ký tự.").optional(),
    username: z
      .string()
      .trim()
      .min(3, "Tên đăng nhập phải có tối thiểu 3 ký tự.")
      .max(50, "Tên đăng nhập tối đa 50 ký tự."),
    password: passwordRule,
    role: userRoleEnum,
    householdId: z.number().int().min(1).optional(),
    memberId: z.number().int().min(1).optional(),
    phone: z.string().trim().max(15, "Số điện thoại tối đa 15 ký tự.").optional(),
    email: z
      .string()
      .trim()
      .max(100, "Email tối đa 100 ký tự.")
      .refine((v) => v === "" || z.string().email().safeParse(v).success, "Email không hợp lệ.")
      .optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    residentLinkMatchesRole(b, ctx);
    if (b.role !== "CU_DAN" && (!b.fullName || b.fullName.length === 0)) {
      ctx.addIssue({ code: "custom", path: ["fullName"], message: "Họ tên không được để trống." });
    }
  });

export const updateUserRoleBody = z
  .object({
    role: userRoleEnum,
    householdId: z.number().int().min(1).optional(),
    memberId: z.number().int().min(1).optional(),
  })
  .strict()
  .superRefine(residentLinkMatchesRole);

export const updateUserStatusBody = z
  .object({
    status: userStatusEnum,
  })
  .strict();
