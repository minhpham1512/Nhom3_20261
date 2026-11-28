import { z } from "zod";

export const passwordRule = z
  .string()
  .min(8, "Mật khẩu phải có tối thiểu 8 ký tự.")
  .refine(
    (v) => /\p{L}/u.test(v) && /\d/.test(v),
    "Mật khẩu phải chứa ít nhất một chữ cái và một chữ số.",
  );

export const loginBody = z
  .object({
    username: z.string().trim().min(1, "Vui lòng nhập tên đăng nhập."),
    password: z.string().min(1, "Vui lòng nhập mật khẩu."),
  })
  .strict();

export const profileUpdateBody = z
  .object({
    fullName: z.string().trim().min(1, "Họ tên không được để trống.").max(100, "Họ tên tối đa 100 ký tự."),
    phone: z
      .string()
      .trim()
      .max(15, "Số điện thoại tối đa 15 ký tự.")
      .optional()
      .nullable(),
    email: z
      .string()
      .trim()
      .max(100, "Email tối đa 100 ký tự.")
      .refine((v) => v === "" || z.string().email().safeParse(v).success, "Email không hợp lệ.")
      .optional()
      .nullable(),
  })
  .strict();

export const changePasswordBody = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
    newPassword: passwordRule,
    confirmNewPassword: z.string().min(1, "Vui lòng nhập mật khẩu xác nhận."),
  })
  .strict()
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    path: ["confirmNewPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });
