import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { recordAuditLog } from "../../lib/audit.js";
import { prisma } from "../../lib/db.js";
import { AppError, notFound } from "../../lib/errors.js";
import { deleteAllUserSessions } from "../../lib/session.js";
import type { Role } from "../../middleware/auth.js";
import { BCRYPT_ROUNDS, accountInclude, toUser } from "../auth/auth.service.js";
import type { listUsersQuery, updateUserRoleBody, userCreateBody } from "./users.schema.js";

function generateTemporaryPassword(): string {
  // Đảm bảo có chữ hoa, chữ thường và chữ số (độ dài 12 ký tự)
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const all = letters + digits;
  const pick = (charset: string) => charset[crypto.randomInt(charset.length)]!;
  const chars = [
    pick("ABCDEFGHJKLMNPQRSTUVWXYZ"),
    pick("abcdefghijkmnopqrstuvwxyz"),
    pick(digits),
    pick(digits),
  ];
  while (chars.length < 12) {
    chars.push(pick(all));
  }
  // Xáo trộn Fisher-Yates
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

async function countActiveAdmins(tx: Prisma.TransactionClient | typeof prisma = prisma) {
  return tx.taiKhoan.count({
    where: {
      trangThai: "ACTIVE",
      vaiTro: { tenVaiTro: "ADMIN" },
    },
  });
}

const memberHasAccount = () =>
  new AppError(409, "MEMBER_ALREADY_HAS_ACCOUNT", "Nhân khẩu này đã có tài khoản cư dân.");

/** Hai request cùng gắn một nhân khẩu vượt qua bước kiểm tra trước: đổi lỗi trùng khóa thành mã lỗi của swagger. */
function mapMemberAccountViolation(err: unknown): never {
  const e = err as { code?: string; meta?: unknown; message?: string };
  if (e?.code === "P2002") {
    const detail = `${JSON.stringify(e.meta ?? {})} ${e.message ?? ""}`;
    if (detail.includes("uq_tai_khoan_nhan_khau") || detail.includes("nhan_khau_id") || detail.includes("nhanKhauId")) {
      throw memberHasAccount();
    }
  }
  throw err;
}

/**
 * Hộ gắn với tài khoản CU_DAN phải đang ở, nhân khẩu phải thực sự thuộc hộ đó (còn cư trú)
 * và chưa có tài khoản khác (exceptAccountId: tài khoản đang được sửa).
 */
async function resolveResidentLink(
  householdId: number | undefined,
  memberId: number | undefined,
  exceptAccountId?: number,
) {
  if (householdId === undefined || memberId === undefined) return null;

  const household = await prisma.hoGiaDinh.findUnique({
    where: { id: householdId },
    select: { id: true, trangThai: true },
  });
  if (household?.trangThai !== "DANG_O") {
    throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", {
      fields: [{ field: "householdId", message: "Hộ không tồn tại hoặc đã chuyển đi." }],
    });
  }

  const member = await prisma.nhanKhau.findUnique({
    where: { id: memberId },
    select: { id: true, hoGiaDinhId: true, hoTen: true, trangThai: true },
  });
  const memberActive =
    member !== null &&
    member.hoGiaDinhId === householdId &&
    member.trangThai !== "DA_CHUYEN_DI" &&
    member.trangThai !== "DA_QUA_DOI";
  if (!memberActive) {
    throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", {
      fields: [
        {
          field: "memberId",
          message: "Nhân khẩu không thuộc hộ này hoặc không còn cư trú tại hộ.",
        },
      ],
    });
  }

  const linked = await prisma.taiKhoan.findFirst({
    where: { nhanKhauId: member.id, ...(exceptAccountId !== undefined ? { id: { not: exceptAccountId } } : {}) },
    select: { id: true },
  });
  if (linked) throw memberHasAccount();

  return { householdId: household.id, memberId: member.id, fullName: member.hoTen };
}

export async function listUsers(q: z.infer<typeof listUsersQuery>) {
  const where: Prisma.TaiKhoanWhereInput = {
    ...(q.status ? { trangThai: q.status } : {}),
    ...(q.role ? { vaiTro: { tenVaiTro: q.role } } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.taiKhoan.count({ where }),
    prisma.taiKhoan.findMany({
      where,
      include: accountInclude,
      orderBy: { id: "asc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);

  return {
    page: q.page,
    pageSize: q.pageSize,
    total,
    items: rows.map(toUser),
  };
}

export async function getUser(userId: number) {
  const row = await prisma.taiKhoan.findUnique({
    where: { id: userId },
    include: accountInclude,
  });
  if (!row) throw notFound("tài khoản");
  return toUser(row);
}

export async function createUser(body: z.infer<typeof userCreateBody>, actorId: number | null) {
  const existing = await prisma.taiKhoan.findFirst({
    where: { tenDangNhap: { equals: body.username, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, "USERNAME_EXISTS", "Tên đăng nhập đã tồn tại.");
  }

  const roleRow = await prisma.vaiTro.findUnique({
    where: { tenVaiTro: body.role },
  });
  if (!roleRow) {
    throw new AppError(400, "VALIDATION_ERROR", "Vai trò không tồn tại trong hệ thống.", {
      fields: [{ field: "role", message: "Vai trò không hợp lệ." }],
    });
  }

  const resident = await resolveResidentLink(body.householdId, body.memberId);

  const hash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);
  const phone = body.phone && body.phone.length > 0 ? body.phone : null;
  const email = body.email && body.email.length > 0 ? body.email : null;
  const hoTen = resident ? resident.fullName : body.fullName!;

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.taiKhoan.create({
      data: {
        tenDangNhap: body.username,
        matKhauHash: hash,
        hoTen,
        soDienThoai: phone,
        email,
        vaiTroId: roleRow.id,
        hoGiaDinhId: resident?.householdId ?? null,
        nhanKhauId: resident?.memberId ?? null,
        trangThai: "ACTIVE",
        buocDoiMatKhau: true,
      },
      include: accountInclude,
    });

    await recordAuditLog(
      {
        taiKhoanId: actorId,
        hanhDong: "CREATE",
        tenBang: "tai_khoan",
        banGhiId: row.id,
        duLieuMoi: {
          username: row.tenDangNhap,
          fullName: row.hoTen,
          role: row.vaiTro.tenVaiTro,
          householdId: row.hoGiaDinhId,
          memberId: row.nhanKhauId,
          status: row.trangThai,
        },
      },
      tx,
    );

    return row;
  }).catch(mapMemberAccountViolation);

  return toUser(created);
}

export async function updateUserRole(
  userId: number,
  body: z.infer<typeof updateUserRoleBody>,
  actorId: number | null,
) {
  const nextRole: Role = body.role;
  if (actorId !== null && userId === actorId) {
    throw new AppError(
      409,
      "SELF_MODIFICATION_NOT_ALLOWED",
      "Admin không được tự thay đổi vai trò của chính mình.",
    );
  }

  const target = await prisma.taiKhoan.findUnique({
    where: { id: userId },
    include: accountInclude,
  });
  if (!target) throw notFound("tài khoản");

  const nextRoleRow = await prisma.vaiTro.findUnique({
    where: { tenVaiTro: nextRole },
  });
  if (!nextRoleRow) {
    throw new AppError(400, "VALIDATION_ERROR", "Vai trò không tồn tại.", {
      fields: [{ field: "role", message: "Vai trò không hợp lệ." }],
    });
  }

  const resident = await resolveResidentLink(body.householdId, body.memberId, userId);

  const isDemotingActiveAdmin =
    target.vaiTro.tenVaiTro === "ADMIN" && target.trangThai === "ACTIVE" && nextRole !== "ADMIN";
  if (isDemotingActiveAdmin) {
    const activeAdmins = await countActiveAdmins();
    if (activeAdmins <= 1) {
      throw new AppError(
        409,
        "LAST_ADMIN_PROTECTED",
        "Không được hạ quyền Admin đang hoạt động cuối cùng của hệ thống.",
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.taiKhoan.update({
      where: { id: userId },
      data: {
        vaiTroId: nextRoleRow.id,
        hoGiaDinhId: resident?.householdId ?? null,
        nhanKhauId: resident?.memberId ?? null,
        // Khi gắn sang nhân khẩu cư dân, đồng bộ họ tên tài khoản theo nhân khẩu đó
        ...(resident ? { hoTen: resident.fullName } : {}),
      },
      include: accountInclude,
    });

    await recordAuditLog(
      {
        taiKhoanId: actorId,
        hanhDong: "UPDATE",
        tenBang: "tai_khoan",
        banGhiId: userId,
        duLieuCu: {
          role: target.vaiTro.tenVaiTro,
          householdId: target.hoGiaDinhId,
          memberId: target.nhanKhauId,
          fullName: target.hoTen,
        },
        duLieuMoi: {
          role: row.vaiTro.tenVaiTro,
          householdId: row.hoGiaDinhId,
          memberId: row.nhanKhauId,
          fullName: row.hoTen,
        },
      },
      tx,
    );

    return row;
  }).catch(mapMemberAccountViolation);

  // Xóa ngay mọi phiên đăng nhập của tài khoản để vai trò mới có hiệu lực tức thời
  await deleteAllUserSessions(userId);
  return toUser(updated);
}

export async function updateUserStatus(
  userId: number,
  nextStatus: "ACTIVE" | "INACTIVE",
  actorId: number | null,
) {
  if (actorId !== null && userId === actorId) {
    throw new AppError(
      409,
      "SELF_MODIFICATION_NOT_ALLOWED",
      "Admin không được tự thay đổi trạng thái tài khoản của chính mình.",
    );
  }

  const target = await prisma.taiKhoan.findUnique({
    where: { id: userId },
    include: accountInclude,
  });
  if (!target) throw notFound("tài khoản");

  const isDisablingActiveAdmin =
    target.vaiTro.tenVaiTro === "ADMIN" &&
    target.trangThai === "ACTIVE" &&
    nextStatus === "INACTIVE";
  if (isDisablingActiveAdmin) {
    const activeAdmins = await countActiveAdmins();
    if (activeAdmins <= 1) {
      throw new AppError(
        409,
        "LAST_ADMIN_PROTECTED",
        "Không được vô hiệu hóa Admin đang hoạt động cuối cùng của hệ thống.",
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.taiKhoan.update({
      where: { id: userId },
      data: {
        trangThai: nextStatus,
        // Kích hoạt lại tài khoản đồng thời mở khóa tạm do đăng nhập sai (theo doc/swagger.yaml)
        ...(nextStatus === "ACTIVE"
          ? { soLanSaiMatKhau: 0, khoaDenThoiGian: null }
          : {}),
      },
      include: accountInclude,
    });

    await recordAuditLog(
      {
        taiKhoanId: actorId,
        hanhDong: "STATUS_CHANGE",
        tenBang: "tai_khoan",
        banGhiId: userId,
        duLieuCu: {
          status: target.trangThai,
          lockedUntil: target.khoaDenThoiGian ? target.khoaDenThoiGian.toISOString() : null,
        },
        duLieuMoi: {
          status: row.trangThai,
          lockedUntil: row.khoaDenThoiGian ? row.khoaDenThoiGian.toISOString() : null,
        },
      },
      tx,
    );

    return row;
  });

  if (nextStatus === "INACTIVE") {
    await deleteAllUserSessions(userId);
  }

  return toUser(updated);
}

export async function resetUserPassword(userId: number, actorId: number | null) {
  if (actorId !== null && userId === actorId) {
    throw new AppError(
      409,
      "SELF_MODIFICATION_NOT_ALLOWED",
      "Không thể tự đặt lại mật khẩu của chính mình qua API này. Vui lòng dùng /api/me/password.",
    );
  }

  const target = await prisma.taiKhoan.findUnique({
    where: { id: userId },
    select: { id: true, tenDangNhap: true },
  });
  if (!target) throw notFound("tài khoản");

  const temporaryPassword = generateTemporaryPassword();
  const hash = await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
    await tx.taiKhoan.update({
      where: { id: userId },
      data: {
        matKhauHash: hash,
        buocDoiMatKhau: true,
        soLanSaiMatKhau: 0,
        khoaDenThoiGian: null,
      },
    });

    await recordAuditLog(
      {
        taiKhoanId: actorId,
        hanhDong: "RESET_PASSWORD",
        tenBang: "tai_khoan",
        banGhiId: userId,
        duLieuMoi: { username: target.tenDangNhap, mustChangePassword: true },
      },
      tx,
    );
  });

  await deleteAllUserSessions(userId);
  return { temporaryPassword };
}
