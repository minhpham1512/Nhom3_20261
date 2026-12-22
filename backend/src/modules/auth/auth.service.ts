import bcrypt from "bcryptjs";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { recordAuditLog } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { AppError, notFound } from "../../lib/errors.js";
import {
  IDLE_TIMEOUT_SECONDS,
  createSession,
  deleteSession,
  replaceUserSessionsWithNew,
} from "../../lib/session.js";
import type { Role } from "../../middleware/auth.js";
import type { changePasswordBody, loginBody, profileUpdateBody } from "./auth.schema.js";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 phút theo US02
export const BCRYPT_ROUNDS = 10;

/** Quan hệ cần nạp để chuyển dòng tai_khoan thành User. */
export const accountInclude = {
  vaiTro: true,
  hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } },
} as const;
export type AccountRow = Prisma.TaiKhoanGetPayload<{ include: typeof accountInclude }>;

export function toUser(row: AccountRow) {
  return {
    id: row.id,
    fullName: row.hoTen,
    username: row.tenDangNhap,
    phone: row.soDienThoai,
    email: row.email,
    role: row.vaiTro.tenVaiTro as Role,
    // Chỉ có với vai trò CU_DAN
    householdId: row.hoGiaDinhId,
    memberId: row.nhanKhauId,
    apartmentCode: row.hoGiaDinh?.canHo.maCanHo ?? null,
    status: row.trangThai as "ACTIVE" | "INACTIVE",
    lockedUntil: row.khoaDenThoiGian ? row.khoaDenThoiGian.toISOString() : null,
    mustChangePassword: row.buocDoiMatKhau,
    createdAt: row.ngayTao.toISOString(),
  };
}

export async function login(
  body: z.infer<typeof loginBody>,
  previousSessionId: string | null,
) {
  const account = await prisma.taiKhoan.findUnique({
    where: { tenDangNhap: body.username },
    include: accountInclude,
  });

  // Trả thông báo chung khi sai tên đăng nhập hoặc tài khoản bị vô hiệu hóa
  if (!account || account.trangThai !== "ACTIVE") {
    throw new AppError(401, "INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu không đúng.");
  }

  const now = new Date();
  if (account.khoaDenThoiGian && account.khoaDenThoiGian.getTime() > now.getTime()) {
    throw new AppError(
      423,
      "ACCOUNT_LOCKED",
      "Tài khoản đang bị khóa tạm thời. Vui lòng thử lại sau.",
      { lockedUntil: account.khoaDenThoiGian.toISOString() },
    );
  }

  const passwordValid = await bcrypt.compare(body.password, account.matKhauHash);
  if (!passwordValid) {
    // Nếu khóa tạm trước đó đã hết hạn thì đếm lại từ 1
    const lockExpired =
      account.khoaDenThoiGian !== null && account.khoaDenThoiGian.getTime() <= now.getTime();
    const nextFailedCount = lockExpired ? 1 : account.soLanSaiMatKhau + 1;

    if (nextFailedCount >= MAX_FAILED_ATTEMPTS) {
      const lockedUntil = new Date(now.getTime() + LOCK_DURATION_MS);
      await prisma.taiKhoan.update({
        where: { id: account.id },
        data: {
          soLanSaiMatKhau: nextFailedCount,
          khoaDenThoiGian: lockedUntil,
        },
      });
      throw new AppError(
        423,
        "ACCOUNT_LOCKED",
        "Tài khoản bị khóa tạm thời 15 phút do đăng nhập sai 5 lần liên tiếp.",
        { lockedUntil: lockedUntil.toISOString() },
      );
    }

    await prisma.taiKhoan.update({
      where: { id: account.id },
      data: {
        soLanSaiMatKhau: nextFailedCount,
        khoaDenThoiGian: null,
      },
    });
    throw new AppError(401, "INVALID_CREDENTIALS", "Tên đăng nhập hoặc mật khẩu không đúng.");
  }

  // Đăng nhập thành công: đặt lại bộ đếm sai mật khẩu, hủy session cũ (nếu có) và tạo session mới
  const updated = await prisma.taiKhoan.update({
    where: { id: account.id },
    data: {
      soLanSaiMatKhau: 0,
      khoaDenThoiGian: null,
    },
    include: accountInclude,
  });

  if (previousSessionId) {
    await deleteSession(previousSessionId);
  }
  const sessionId = await createSession(updated.id);

  return {
    sessionId,
    response: {
      idleTimeoutSeconds: IDLE_TIMEOUT_SECONDS,
      user: toUser(updated),
    },
  };
}

export async function logout(sessionId?: string) {
  if (sessionId) {
    await deleteSession(sessionId);
  }
}

export async function getMyProfile(userId: number) {
  const account = await prisma.taiKhoan.findUnique({
    where: { id: userId },
    include: accountInclude,
  });
  if (!account) throw notFound("tài khoản");
  return toUser(account);
}

export async function updateMyProfile(userId: number, body: z.infer<typeof profileUpdateBody>) {
  const existing = await prisma.taiKhoan.findUnique({
    where: { id: userId },
    include: accountInclude,
  });
  if (!existing) throw notFound("tài khoản");

  const nextPhone = body.phone && body.phone.length > 0 ? body.phone : null;
  const nextEmail = body.email && body.email.length > 0 ? body.email : null;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.taiKhoan.update({
      where: { id: userId },
      data: {
        hoTen: body.fullName,
        soDienThoai: nextPhone,
        email: nextEmail,
      },
      include: accountInclude,
    });

    await recordAuditLog(
      {
        taiKhoanId: userId,
        hanhDong: "UPDATE",
        tenBang: "tai_khoan",
        banGhiId: userId,
        duLieuCu: {
          fullName: existing.hoTen,
          phone: existing.soDienThoai,
          email: existing.email,
        },
        duLieuMoi: {
          fullName: row.hoTen,
          phone: row.soDienThoai,
          email: row.email,
        },
      },
      tx,
    );

    return row;
  });

  return toUser(updated);
}

export async function changeMyPassword(userId: number, body: z.infer<typeof changePasswordBody>) {
  const account = await prisma.taiKhoan.findUnique({
    where: { id: userId },
  });
  if (!account) throw notFound("tài khoản");

  const currentValid = await bcrypt.compare(body.currentPassword, account.matKhauHash);
  if (!currentValid) {
    throw new AppError(400, "INVALID_CURRENT_PASSWORD", "Mật khẩu hiện tại không đúng.", {
      fields: [{ field: "currentPassword", message: "Mật khẩu hiện tại không đúng." }],
    });
  }

  const nextHash = await bcrypt.hash(body.newPassword, BCRYPT_ROUNDS);
  await prisma.taiKhoan.update({
    where: { id: userId },
    data: {
      matKhauHash: nextHash,
      buocDoiMatKhau: false,
      soLanSaiMatKhau: 0,
      khoaDenThoiGian: null,
    },
  });

  // Xóa mọi phiên khác, cấp lại session id mới cho phiên hiện tại
  const newSessionId = await replaceUserSessionsWithNew(userId);
  return { newSessionId };
}
