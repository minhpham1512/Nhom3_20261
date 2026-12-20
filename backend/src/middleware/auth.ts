import type { RequestHandler } from "express";
import { prisma } from "../lib/db.js";
import { AppError } from "../lib/errors.js";
import {
  clearSessionCookie,
  deleteSession,
  getSessionIdFromRequest,
  refreshSession,
  setSessionCookie,
} from "../lib/session.js";

export type Role = "ADMIN" | "KE_TOAN" | "CAN_BO_CU_DAN" | "TRUONG_BQT" | "CU_DAN";
const ROLES: Role[] = ["ADMIN", "KE_TOAN", "CAN_BO_CU_DAN", "TRUONG_BQT", "CU_DAN"];

declare module "express-serve-static-core" {
  interface Request {
    user?: {
      id: number | null;
      role: Role;
      mustChangePassword?: boolean;
      sessionId?: string;
    };
  }
}

// Khi mustChangePassword = true, chỉ 3 endpoint này được phép truy cập (theo doc/swagger.yaml).
function isAllowedWhenPasswordChangeRequired(method: string, originalUrl: string): boolean {
  const path = originalUrl.split("?")[0] ?? "";
  if (method === "GET" && path === "/api/me") return true;
  if (method === "PUT" && path === "/api/me/password") return true;
  if (method === "POST" && path === "/api/auth/logout") return true;
  return false;
}

// Middleware xác thực phiên đăng nhập qua cookie HttpOnly `bluemoon.sid`.
// Nếu ALLOW_DEV_AUTH=true trong .env và không có cookie, vẫn cho phép fallback X-Dev-Role để test nội bộ.
export const authenticate: RequestHandler = async (req, res, next) => {
  const sessionId = getSessionIdFromRequest(req);

  if (sessionId) {
    const session = await prisma.phienDangNhap.findUnique({
      where: { id: sessionId },
      include: {
        taiKhoan: {
          include: { vaiTro: true },
        },
      },
    });

    if (!session || session.hetHanLuc.getTime() <= Date.now()) {
      if (session) await deleteSession(sessionId);
      clearSessionCookie(res);
      throw new AppError(401, "UNAUTHORIZED", "Chưa đăng nhập hoặc phiên đã hết hạn.");
    }

    const account = session.taiKhoan;
    const isLocked =
      account.khoaDenThoiGian !== null && account.khoaDenThoiGian.getTime() > Date.now();
    if (account.trangThai !== "ACTIVE" || isLocked) {
      await deleteSession(sessionId);
      clearSessionCookie(res);
      throw new AppError(401, "UNAUTHORIZED", "Phiên đăng nhập không còn hiệu lực.");
    }

    const role = account.vaiTro.tenVaiTro as Role;
    if (!ROLES.includes(role)) {
      await deleteSession(sessionId);
      clearSessionCookie(res);
      throw new AppError(401, "UNAUTHORIZED", "Vai trò tài khoản không hợp lệ.");
    }

    // Gia hạn phiên thêm 30 phút (rolling session) trên mỗi request hợp lệ
    await refreshSession(sessionId);
    setSessionCookie(res, sessionId);

    req.user = {
      id: account.id,
      role,
      mustChangePassword: account.buocDoiMatKhau,
      sessionId,
    };

    if (
      account.buocDoiMatKhau &&
      !isAllowedWhenPasswordChangeRequired(req.method, req.originalUrl)
    ) {
      throw new AppError(
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "Tài khoản phải đổi mật khẩu tạm trước khi sử dụng chức năng khác.",
      );
    }

    next();
    return;
  }

  // Fallback tùy chọn cho môi trường phát triển nếu bật ALLOW_DEV_AUTH=true
  if (process.env.ALLOW_DEV_AUTH === "true") {
    const devRole = req.header("x-dev-role") as Role | undefined;
    if (devRole && ROLES.includes(devRole)) {
      const id = Number(req.header("x-dev-user-id"));
      req.user = {
        id: Number.isInteger(id) && id > 0 ? id : null,
        role: devRole,
        mustChangePassword: false,
      };
      next();
      return;
    }
  }

  throw new AppError(401, "UNAUTHORIZED", "Chưa đăng nhập hoặc phiên không hợp lệ.");
};

export const requireRoles =
  (...allowed: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user || !allowed.includes(req.user.role)) {
      throw new AppError(403, "FORBIDDEN", "Bạn không đủ quyền thực hiện thao tác này.");
    }
    next();
  };
