import { z, ZodIssueCode, type ZodErrorMap, type ZodType } from "zod";
import { AppError } from "../lib/errors.js";

// Thông báo mặc định của zod bằng tiếng Việt. Thông báo viết riêng trong schema vẫn được ưu tiên.
const vietnameseErrorMap: ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case ZodIssueCode.invalid_type:
      if (issue.received === "undefined" || issue.received === "null") {
        return { message: "Trường này là bắt buộc." };
      }
      return { message: `Sai kiểu dữ liệu: cần ${issue.expected}, nhận ${issue.received}.` };
    case ZodIssueCode.invalid_enum_value:
      return { message: `Giá trị không hợp lệ. Chỉ nhận: ${issue.options.join(", ")}.` };
    case ZodIssueCode.unrecognized_keys:
      return { message: `Trường không được phép: ${issue.keys.join(", ")}.` };
    case ZodIssueCode.invalid_string:
      if (issue.validation === "email") return { message: "Email không hợp lệ." };
      return { message: "Định dạng không hợp lệ." };
    case ZodIssueCode.too_small:
      if (issue.type === "string") return { message: `Tối thiểu ${issue.minimum} ký tự.` };
      if (issue.type === "array") return { message: `Cần ít nhất ${issue.minimum} phần tử.` };
      return { message: `Giá trị phải ${issue.inclusive ? "từ" : "lớn hơn"} ${issue.minimum}.` };
    case ZodIssueCode.too_big:
      if (issue.type === "string") return { message: `Tối đa ${issue.maximum} ký tự.` };
      if (issue.type === "array") return { message: `Tối đa ${issue.maximum} phần tử.` };
      return { message: `Giá trị phải ${issue.inclusive ? "không quá" : "nhỏ hơn"} ${issue.maximum}.` };
    case ZodIssueCode.not_multiple_of:
      return { message: `Giá trị phải là bội số của ${issue.multipleOf}.` };
    case ZodIssueCode.invalid_date:
      return { message: "Ngày không hợp lệ." };
    default:
      return { message: ctx.defaultError };
  }
};
z.setErrorMap(vietnameseErrorMap);

// Parse dữ liệu bằng zod; lỗi trả về dạng { code, message, fields: [{field, message}] } của swagger.
export function parse<T>(schema: ZodType<T, any, any>, data: unknown, field = ""): T {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const fields = result.error.issues.map((i) => ({
    field: i.path.join(".") || field,
    message: i.message,
  }));
  throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", { fields });
}
