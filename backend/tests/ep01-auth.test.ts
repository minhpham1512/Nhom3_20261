import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Request, Response } from "express";
import { AppError } from "../src/lib/errors.js";
import {
  SESSION_COOKIE_NAME,
  generateSessionId,
  getSessionIdFromRequest,
} from "../src/lib/session.js";
import { requireRoles } from "../src/middleware/auth.js";
import { listAuditLogsQuery } from "../src/modules/audit-logs/audit-logs.schema.js";
import {
  changePasswordBody,
  loginBody,
  passwordRule,
  profileUpdateBody,
} from "../src/modules/auth/auth.schema.js";
import {
  listUsersQuery,
  updateUserRoleBody,
  updateUserStatusBody,
  userCreateBody,
} from "../src/modules/users/users.schema.js";

describe("EP01 - Quy tắc mật khẩu & xác thực đầu vào (auth.schema)", () => {
  it("chấp nhận mật khẩu từ 8 ký tự trở lên có cả chữ và số", () => {
    assert.equal(passwordRule.safeParse("Admin@123").success, true);
    assert.equal(passwordRule.safeParse("matkhau1").success, true);
  });

  it("từ chối mật khẩu quá ngắn hoặc thiếu chữ/số", () => {
    assert.equal(passwordRule.safeParse("Ab12345").success, false);
    assert.equal(passwordRule.safeParse("abcdefgh").success, false);
    assert.equal(passwordRule.safeParse("12345678").success, false);
  });

  it("loginBody từ chối trường thừa (strict mode)", () => {
    assert.equal(
      loginBody.safeParse({ username: "admin", password: "Admin@123", extra: true }).success,
      false,
    );
    assert.equal(
      loginBody.safeParse({ username: "admin", password: "Admin@123" }).success,
      true,
    );
  });

  it("profileUpdateBody không cho phép tự gửi trường role hoặc username", () => {
    assert.equal(
      profileUpdateBody.safeParse({ fullName: "Nguyễn Văn A", role: "ADMIN" }).success,
      false,
    );
    assert.equal(
      profileUpdateBody.safeParse({
        fullName: "Nguyễn Văn A",
        phone: "0912345678",
        email: "a@bluemoon.vn",
      }).success,
      true,
    );
  });

  it("changePasswordBody yêu cầu confirmNewPassword khớp với newPassword", () => {
    const mismatch = changePasswordBody.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "NewPassword1",
      confirmNewPassword: "NewPassword2",
    });
    assert.equal(mismatch.success, false);

    const valid = changePasswordBody.safeParse({
      currentPassword: "OldPassword1",
      newPassword: "NewPassword1",
      confirmNewPassword: "NewPassword1",
    });
    assert.equal(valid.success, true);
  });
});

describe("EP01 - Quản lý tài khoản & nhật ký (users.schema & audit-logs.schema)", () => {
  it("userCreateBody kiểm tra đầy đủ username, mật khẩu và vai trò hợp lệ", () => {
    assert.equal(
      userCreateBody.safeParse({
        fullName: "Kế toán viên",
        username: "ketoan01",
        password: "Password123",
        role: "KE_TOAN",
      }).success,
      true,
    );
    assert.equal(
      userCreateBody.safeParse({
        fullName: "Kế toán viên",
        username: "ab",
        password: "Password123",
        role: "KE_TOAN",
      }).success,
      false,
    );
    assert.equal(
      userCreateBody.safeParse({
        fullName: "Kế toán viên",
        username: "ketoan01",
        password: "Password123",
        role: "SUPER_ADMIN",
      }).success,
      false,
    );
  });

  it("tài khoản CU_DAN bắt buộc gắn cả hộ và nhân khẩu trong hộ, tài khoản nhân viên thì không được gắn", () => {
    const base = { username: "cudan01", password: "Password123" };
    // CU_DAN: cần cả householdId và memberId, fullName không bắt buộc (tự lấy theo nhân khẩu)
    assert.equal(userCreateBody.safeParse({ ...base, role: "CU_DAN", householdId: 1, memberId: 10 }).success, true);
    assert.equal(userCreateBody.safeParse({ ...base, fullName: "Đỗ Anh Tuấn", role: "CU_DAN", householdId: 1, memberId: 10 }).success, true);
    // Thiếu householdId hoặc thiếu memberId đều bị từ chối
    assert.equal(userCreateBody.safeParse({ ...base, role: "CU_DAN" }).success, false);
    assert.equal(userCreateBody.safeParse({ ...base, role: "CU_DAN", householdId: 1 }).success, false);
    assert.equal(userCreateBody.safeParse({ ...base, role: "CU_DAN", memberId: 10 }).success, false);
    // Vai trò nhân viên: bắt buộc có fullName, không được gửi householdId / memberId
    assert.equal(userCreateBody.safeParse({ ...base, role: "KE_TOAN" }).success, false);
    assert.equal(userCreateBody.safeParse({ ...base, fullName: "Kế toán", role: "KE_TOAN", householdId: 1 }).success, false);
    assert.equal(userCreateBody.safeParse({ ...base, fullName: "Kế toán", role: "KE_TOAN", memberId: 10 }).success, false);
    // Đổi vai trò sang CU_DAN cũng bắt buộc cả householdId và memberId
    assert.equal(updateUserRoleBody.safeParse({ role: "CU_DAN" }).success, false);
    assert.equal(updateUserRoleBody.safeParse({ role: "CU_DAN", householdId: 1 }).success, false);
    assert.equal(updateUserRoleBody.safeParse({ role: "CU_DAN", memberId: 10 }).success, false);
    assert.equal(updateUserRoleBody.safeParse({ role: "CU_DAN", householdId: 1, memberId: 10 }).success, true);
    assert.equal(updateUserRoleBody.safeParse({ role: "KE_TOAN", memberId: 10 }).success, false);
  });

  it("updateUserRoleBody và updateUserStatusBody chỉ nhận enum chuẩn", () => {
    assert.equal(updateUserRoleBody.safeParse({ role: "TRUONG_BQT" }).success, true);
    assert.equal(updateUserRoleBody.safeParse({ role: "INVALID" }).success, false);
    assert.equal(updateUserStatusBody.safeParse({ status: "INACTIVE" }).success, true);
    assert.equal(updateUserStatusBody.safeParse({ status: "LOCKED" }).success, false);
  });

  it("listUsersQuery áp dụng phân trang mặc định", () => {
    const parsed = listUsersQuery.parse({});
    assert.equal(parsed.page, 1);
    assert.equal(parsed.pageSize, 20);
  });

  it("listAuditLogsQuery chặn khoảng thời gian to < from", () => {
    const badRange = listAuditLogsQuery.safeParse({
      from: "2026-12-10T00:00:00Z",
      to: "2026-12-01T00:00:00Z",
    });
    assert.equal(badRange.success, false);

    const goodRange = listAuditLogsQuery.safeParse({
      from: "2026-12-01T00:00:00Z",
      to: "2026-12-10T00:00:00Z",
      action: "CREATE",
    });
    assert.equal(goodRange.success, true);
  });
});

describe("EP01 - Session cookie & phân quyền RBAC", () => {
  it("generateSessionId tạo chuỗi hex 64 ký tự ngẫu nhiên không trùng lặp", () => {
    const s1 = generateSessionId();
    const s2 = generateSessionId();
    assert.match(s1, /^[0-9a-f]{64}$/);
    assert.notEqual(s1, s2);
  });

  it("getSessionIdFromRequest đọc đúng cookie bluemoon.sid từ header", () => {
    const req = {
      headers: { cookie: `theme=dark; ${SESSION_COOKIE_NAME}=abc123def; foo=bar` },
    } as Request;
    assert.equal(getSessionIdFromRequest(req), "abc123def");

    const emptyReq = { headers: {} } as Request;
    assert.equal(getSessionIdFromRequest(emptyReq), null);
  });

  it("requireRoles cho phép đúng vai trò và ném 403 FORBIDDEN khi sai vai trò", () => {
    const guard = requireRoles("ADMIN");
    let calledNext = false;
    const okReq = { user: { id: 1, role: "ADMIN" } } as Request;
    guard(okReq, {} as Response, () => {
      calledNext = true;
    });
    assert.equal(calledNext, true);

    const deniedReq = { user: { id: 2, role: "KE_TOAN" } } as Request;
    assert.throws(
      () => guard(deniedReq, {} as Response, () => {}),
      (err: unknown) => err instanceof AppError && err.status === 403 && err.code === "FORBIDDEN",
    );
  });
});
