import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Request, Response } from "express";
import { z } from "zod";
import { lastDayOfMonth, monthRange, parseDateOnly, toDateOnly } from "../src/lib/dates.js";
import { AppError, notFound } from "../src/lib/errors.js";
import { amountInWords } from "../src/lib/money-words.js";
import { pageQuery } from "../src/lib/pagination.js";
import { boolQuery, dateString, idParam, money, monthString } from "../src/lib/schemas.js";
import { errorHandler, notFoundHandler } from "../src/middleware/error.js";
import { parse } from "../src/middleware/validate.js";

function createMockRes() {
  let statusCode = 200;
  let body: unknown = undefined;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
  };
}

describe("lib/dates - Xử lý ngày và kỳ thu", () => {
  it("toDateOnly và parseDateOnly chuyển đổi chính xác YYYY-MM-DD", () => {
    const d = parseDateOnly("2026-12-06");
    assert.equal(d.toISOString(), "2026-12-06T00:00:00.000Z");
    assert.equal(toDateOnly(d), "2026-12-06");
  });

  it("lastDayOfMonth xử lý đúng năm nhuận, không nhuận, tháng 31 ngày và tháng 12", () => {
    assert.equal(lastDayOfMonth("2024-02"), "2024-02-29");
    assert.equal(lastDayOfMonth("2026-02"), "2026-02-28");
    assert.equal(lastDayOfMonth("2026-04"), "2026-04-30");
    assert.equal(lastDayOfMonth("2026-01"), "2026-01-31");
    assert.equal(lastDayOfMonth("2026-12"), "2026-12-31");
  });

  it("monthRange tính đúng ranh giới [start, end) theo giờ Việt Nam (UTC+7)", () => {
    const nov = monthRange("2026-11");
    assert.equal(nov.start.toISOString(), "2026-10-31T17:00:00.000Z");
    assert.equal(nov.end.toISOString(), "2026-11-30T17:00:00.000Z");

    const dec = monthRange("2026-12");
    assert.equal(dec.start.toISOString(), "2026-11-30T17:00:00.000Z");
    assert.equal(dec.end.toISOString(), "2026-12-31T17:00:00.000Z");
  });
});

describe("lib/money-words - Đọc số tiền thành chữ tiếng Việt", () => {
  it("đọc đúng các trường hợp biên và số lớn", () => {
    assert.equal(amountInWords(0), "Không đồng");
    assert.equal(amountInWords(5), "Năm đồng");
    assert.equal(amountInWords(15), "Mười lăm đồng");
    assert.equal(amountInWords(21), "Hai mươi mốt đồng");
    assert.equal(amountInWords(105), "Một trăm linh năm đồng");
    assert.equal(amountInWords(1_005), "Một nghìn không trăm linh năm đồng");
    assert.equal(amountInWords(1_250_000), "Một triệu hai trăm năm mươi nghìn đồng");
    assert.equal(amountInWords(1_000_000_000), "Một tỷ đồng");
    assert.equal(amountInWords(2_000_000_005n), "Hai tỷ không trăm linh năm đồng");
  });

  it("ném RangeError khi số tiền âm", () => {
    assert.throws(() => amountInWords(-1), RangeError);
    assert.throws(() => amountInWords(-1000n), RangeError);
  });
});

describe("lib/schemas & lib/pagination - Schema dùng chung", () => {
  it("dateString chấp nhận ngày thật và từ chối ngày không tồn tại hoặc sai định dạng", () => {
    assert.equal(dateString.safeParse("2024-02-29").success, true);
    assert.equal(dateString.safeParse("2026-12-21").success, true);
    assert.equal(dateString.safeParse("2026-02-30").success, false);
    assert.equal(dateString.safeParse("2026-13-01").success, false);
    assert.equal(dateString.safeParse("21/12/2026").success, false);
  });

  it("money chấp nhận 0 và số nguyên dương, từ chối số âm và số thực", () => {
    assert.equal(money.safeParse(0).success, true);
    assert.equal(money.safeParse(15000).success, true);
    assert.equal(money.safeParse(-1).success, false);
    assert.equal(money.safeParse(10.5).success, false);
  });

  it("idParam ép kiểu số nguyên >= 1", () => {
    assert.equal(idParam.parse("42"), 42);
    assert.equal(idParam.safeParse("0").success, false);
    assert.equal(idParam.safeParse("abc").success, false);
    assert.equal(idParam.safeParse("1.5").success, false);
  });

  it("monthString chỉ nhận YYYY-MM với tháng 01-12", () => {
    assert.equal(monthString.safeParse("2026-01").success, true);
    assert.equal(monthString.safeParse("2026-12").success, true);
    assert.equal(monthString.safeParse("2026-00").success, false);
    assert.equal(monthString.safeParse("2026-13").success, false);
    assert.equal(monthString.safeParse("2026-1").success, false);
  });

  it("boolQuery chỉ nhận đúng chuỗi 'true' hoặc 'false'", () => {
    assert.equal(boolQuery.parse("true"), true);
    assert.equal(boolQuery.parse("false"), false);
    assert.equal(boolQuery.safeParse("1").success, false);
    assert.equal(boolQuery.safeParse("yes").success, false);
  });

  it("pageQuery áp dụng mặc định page=1, pageSize=20 và giới hạn tối đa 100", () => {
    const schema = z.object(pageQuery);
    assert.deepEqual(schema.parse({}), { page: 1, pageSize: 20 });
    assert.deepEqual(schema.parse({ page: "2", pageSize: "50" }), { page: 2, pageSize: 50 });
    assert.equal(schema.safeParse({ page: "0" }).success, false);
    assert.equal(schema.safeParse({ pageSize: "101" }).success, false);
  });
});

describe("middleware/validate - Hàm parse trả lỗi tiếng Việt theo chuẩn swagger", () => {
  const sampleSchema = z
    .object({
      name: z.string().min(2),
      age: z.number().min(1),
      role: z.enum(["ADMIN", "CU_DAN"]),
      email: z.string().email(),
    })
    .strict();

  it("trả về dữ liệu đã parse khi hợp lệ", () => {
    const parsed = parse(sampleSchema, {
      name: "Minh",
      age: 20,
      role: "ADMIN",
      email: "minh@bluemoon.vn",
    });
    assert.equal(parsed.name, "Minh");
    assert.equal(parsed.role, "ADMIN");
  });

  it("ném AppError 400 VALIDATION_ERROR kèm thông báo tiếng Việt cho các lỗi phổ biến", () => {
    assert.throws(
      () =>
        parse(sampleSchema, {
          name: "A",
          age: "20",
          role: "OTHER",
          email: "bad-email",
          extra: true,
        }),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.status, 400);
        assert.equal(err.code, "VALIDATION_ERROR");
        const fields = err.details?.fields as Array<{ field: string; message: string }>;
        assert.ok(Array.isArray(fields));
        const byField = new Map(fields.map((f) => [f.field, f.message]));
        assert.match(byField.get("name") ?? "", /Tối thiểu 2 ký tự/);
        assert.match(byField.get("age") ?? "", /Sai kiểu dữ liệu/);
        assert.match(byField.get("role") ?? "", /Giá trị không hợp lệ/);
        assert.match(byField.get("email") ?? "", /Email không hợp lệ/);
        assert.ok(fields.some((f) => f.message.includes("Trường không được phép")));
        return true;
      },
    );
  });

  it("báo bắt buộc và dùng tên field fallback cho schema gốc", () => {
    assert.throws(
      () => parse(z.string(), undefined, "token"),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        const fields = err.details?.fields as Array<{ field: string; message: string }>;
        assert.deepEqual(fields, [{ field: "token", message: "Trường này là bắt buộc." }]);
        return true;
      },
    );
  });
});

describe("middleware/error - notFoundHandler và errorHandler", () => {
  it("notFoundHandler chuyển tiếp AppError 404 RESOURCE_NOT_FOUND", () => {
    let captured: unknown;
    notFoundHandler({} as Request, {} as Response, (err?: unknown) => {
      captured = err;
    });
    assert.ok(captured instanceof AppError);
    assert.equal(captured.status, 404);
    assert.equal(captured.code, "RESOURCE_NOT_FOUND");
  });

  it("errorHandler định dạng VALIDATION_ERROR với fields ngang hàng", () => {
    const mock = createMockRes();
    const fields = [{ field: "username", message: "Bắt buộc." }];
    errorHandler(
      new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", { fields }),
      {} as Request,
      mock.res,
      () => {},
    );
    assert.equal(mock.getStatus(), 400);
    assert.deepEqual(mock.getBody(), {
      code: "VALIDATION_ERROR",
      message: "Dữ liệu đầu vào không hợp lệ.",
      fields,
    });
  });

  it("errorHandler định dạng AppError thường kèm details", () => {
    const mock = createMockRes();
    errorHandler(notFound("hộ gia đình"), {} as Request, mock.res, () => {});
    assert.equal(mock.getStatus(), 404);
    assert.equal(mock.getBody().code, "RESOURCE_NOT_FOUND");
    assert.equal(mock.getBody().message, "Không tìm thấy hộ gia đình.");
  });

  it("errorHandler xử lý JSON body hỏng (entity.parse.failed)", () => {
    const mock = createMockRes();
    errorHandler({ type: "entity.parse.failed" }, {} as Request, mock.res, () => {});
    assert.equal(mock.getStatus(), 400);
    assert.deepEqual(mock.getBody(), {
      code: "VALIDATION_ERROR",
      message: "Nội dung JSON không hợp lệ.",
      fields: [],
    });
  });

  it("errorHandler trả 500 INTERNAL_ERROR cho lỗi ngoài dự kiến", () => {
    const mock = createMockRes();
    const originalConsoleError = console.error;
    console.error = () => {};
    try {
      errorHandler(new Error("boom"), {} as Request, mock.res, () => {});
    } finally {
      console.error = originalConsoleError;
    }
    assert.equal(mock.getStatus(), 500);
    assert.deepEqual(mock.getBody(), {
      code: "INTERNAL_ERROR",
      message: "Lỗi hệ thống.",
    });
  });
});
