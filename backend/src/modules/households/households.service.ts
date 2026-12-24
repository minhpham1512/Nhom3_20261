import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { parseDateOnly, today, toDateOnly } from "../../lib/dates.js";
import type { Role } from "../../middleware/auth.js";
import type {
  householdCreateBody,
  householdUpdateBody,
  listHouseholdsQuery,
  memberCreateBody,
  memberUpdateBody,
} from "./households.schema.js";

type Tx = Prisma.TransactionClient;

// Từ 14 tuổi trở lên bắt buộc có CCCD (acceptance criteria US09).
const ID_REQUIRED_AGE = 14;
export const HEAD_RELATIONSHIP = "Chủ hộ";
// Nhân khẩu còn ở trong hộ; khi hộ ngừng quản lý thì chuyển những người này sang DA_CHUYEN_DI.
export const RESIDING_STATUSES = ["THUONG_TRU", "TAM_TRU", "TAM_VANG"];
// Khoản phải nộp còn thiếu tiền thì chưa được ngừng quản lý hộ.
const UNPAID_DUE_STATUSES = ["CHUA_NOP", "NOP_THIEU"];

/* ---------- Chuyển dòng DB thành dạng API (doc/swagger.yaml) ---------- */

const householdInclude = {
  canHo: true,
  nhanKhau: { where: { isChuHo: true }, select: { id: true, hoTen: true } },
} as const;
type HouseholdRow = Prisma.HoGiaDinhGetPayload<{ include: typeof householdInclude }>;
type MemberRow = Prisma.NhanKhauGetPayload<object>;

function toHousehold(row: HouseholdRow) {
  const head = row.nhanKhau[0];
  return {
    id: row.id,
    apartmentCode: row.canHo.maCanHo,
    areaM2: Number(row.canHo.dienTich),
    headOfHouseholdName: head?.hoTen,
    headMemberId: head?.id ?? null,
    moveInDate: toDateOnly(row.ngayChuyenDen),
    status: row.trangThai as "DANG_O" | "DA_CHUYEN_DI",
  };
}

export function toMember(row: MemberRow) {
  return {
    id: row.id,
    householdId: row.hoGiaDinhId,
    fullName: row.hoTen,
    dateOfBirth: toDateOnly(row.ngaySinh),
    gender: row.gioiTinh as "Nam" | "Nữ" | "Khác",
    identityNumber: row.soCccd ?? null,
    relationshipToHead: row.quanHeChuHo,
    isHouseholdHead: row.isChuHo,
    status: row.trangThai as "THUONG_TRU" | "TAM_VANG" | "TAM_TRU" | "DA_CHUYEN_DI" | "DA_QUA_DOI",
  };
}

/* ---------- Kiểm tra nghiệp vụ ---------- */

export const fieldError = (field: string, message: string) =>
  new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", {
    fields: [{ field, message }],
  });

const duplicateIdentity = () =>
  new AppError(409, "DUPLICATE_IDENTITY_NUMBER", "Số CCCD đã tồn tại trong hệ thống.");

/** Tuổi tròn tính đến hôm nay, từ ngày sinh YYYY-MM-DD. */
function ageOn(dateOfBirth: string, on = today()): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number) as [number, number, number];
  const [ty, tm, td] = on.split("-").map(Number) as [number, number, number];
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Ngày sinh không ở tương lai; từ 14 tuổi phải có CCCD. */
export function checkPerson(field: string, dateOfBirth: string, identity: string | null | undefined) {
  if (dateOfBirth > today()) throw fieldError(`${field}dateOfBirth`, "Ngày sinh không được ở tương lai.");
  if (!identity && ageOn(dateOfBirth) >= ID_REQUIRED_AGE) {
    throw fieldError(`${field}identityNumber`, "Người từ 14 tuổi trở lên bắt buộc có CCCD.");
  }
}

export async function assertIdentityFree(identity: string | null | undefined, db: Tx | typeof prisma, exceptMemberId?: number) {
  if (!identity) return;
  const dup = await db.nhanKhau.findUnique({ where: { soCccd: identity }, select: { id: true } });
  if (dup && dup.id !== exceptMemberId) throw duplicateIdentity();
}

/** Lỗi trùng khóa do hai request cùng lúc vượt qua bước kiểm tra trước: đổi thành mã lỗi của swagger. */
export function mapUniqueViolation(err: unknown): never {
  const e = err as { code?: string; meta?: unknown; message?: string };
  if (e?.code === "P2002") {
    const detail = `${JSON.stringify(e.meta ?? {})} ${e.message ?? ""}`;
    if (detail.includes("so_cccd") || detail.includes("soCccd")) throw duplicateIdentity();
    if (detail.includes("uq_ho_gia_dinh_can_ho_dang_o") || detail.includes("canHoId")) {
      throw new AppError(409, "APARTMENT_OCCUPIED", "Căn hộ đã có hộ đang ở.");
    }
  }
  throw err;
}

// Chỉ ghi người thực hiện khi tài khoản tồn tại (X-Dev-User-Id có thể là id tùy ý).
export async function existingUserId(id: number | null) {
  if (!id) return null;
  return (await prisma.taiKhoan.findUnique({ where: { id }, select: { id: true } }))?.id ?? null;
}

export async function findHousehold(id: number, db: Tx | typeof prisma = prisma) {
  const row = await db.hoGiaDinh.findUnique({ where: { id }, include: householdInclude });
  if (!row) throw notFound("hộ gia đình");
  return row;
}

export function assertHouseholdActive(row: { trangThai: string }) {
  if (row.trangThai !== "DANG_O") {
    throw new AppError(400, "VALIDATION_ERROR", "Hộ đã chuyển đi, không thể thay đổi thông tin.", {
      fields: [],
    });
  }
}

/**
 * Người đã rời hộ (chuyển đi, qua đời, hộ ngừng quản lý) không còn đăng nhập bằng tài khoản cư dân:
 * vô hiệu hóa tài khoản CU_DAN khớp điều kiện và hủy mọi phiên đăng nhập của chúng. Trả về số tài khoản.
 */
export async function deactivateResidentAccounts(
  tx: Tx,
  where: Prisma.TaiKhoanWhereInput,
  actorId: number | null,
  reason: string,
) {
  const accounts = await tx.taiKhoan.findMany({
    where: { ...where, trangThai: "ACTIVE", vaiTro: { tenVaiTro: "CU_DAN" } },
    select: { id: true },
  });
  if (accounts.length === 0) return 0;
  const ids = accounts.map((a) => a.id);
  await tx.taiKhoan.updateMany({ where: { id: { in: ids } }, data: { trangThai: "INACTIVE" } });
  await tx.phienDangNhap.deleteMany({ where: { taiKhoanId: { in: ids } } });
  for (const id of ids) {
    await recordAuditLog(
      {
        taiKhoanId: actorId,
        hanhDong: "STATUS_CHANGE",
        tenBang: "tai_khoan",
        banGhiId: id,
        duLieuCu: { status: "ACTIVE" },
        duLieuMoi: { status: "INACTIVE", reason },
      },
      tx,
    );
  }
  return ids.length;
}

/** Mã hộ khẩu HK-<mã căn>; căn từng có hộ khác thì thêm hậu tố -2, -3, ... */
async function nextHouseholdCode(tx: Tx, apartmentCode: string) {
  const base = `HK-${apartmentCode}`;
  const taken = new Set(
    (
      await tx.hoGiaDinh.findMany({
        where: { maHoKhau: { startsWith: base } },
        select: { maHoKhau: true },
      })
    ).map((r) => r.maHoKhau),
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/* ---------- Trạng thái tạm vắng theo ngày (US11) ---------- */

/**
 * Trạng thái TAM_VANG đi theo hiệu lực của bản ghi tạm vắng: còn hiệu lực hôm nay thì TAM_VANG,
 * hết hiệu lực thì trở lại THUONG_TRU. Không có job chạy định kỳ nên đồng bộ mỗi khi đọc nhân khẩu.
 */
export async function refreshResidenceStatuses(db: Tx | typeof prisma = prisma) {
  const now = parseDateOnly(today());
  await db.$executeRaw`
    UPDATE nhan_khau n SET trang_thai = 'TAM_VANG'
    WHERE n.trang_thai = 'THUONG_TRU' AND EXISTS (
      SELECT 1 FROM tam_tru_tam_vang t
      WHERE t.nhan_khau_id = n.id AND t.loai_khai_bao = 'TAM_VANG' AND t.tu_ngay <= ${now} AND t.den_ngay >= ${now})`;
  await db.$executeRaw`
    UPDATE nhan_khau n SET trang_thai = 'THUONG_TRU'
    WHERE n.trang_thai = 'TAM_VANG' AND NOT EXISTS (
      SELECT 1 FROM tam_tru_tam_vang t
      WHERE t.nhan_khau_id = n.id AND t.loai_khai_bao = 'TAM_VANG' AND t.tu_ngay <= ${now} AND t.den_ngay >= ${now})`;
}

/* ---------- Hộ gia đình ---------- */

/** Id các hộ khớp từ khóa: mã căn, mã hộ khẩu hoặc tên nhân khẩu (không phân biệt dấu, hoa/thường). */
async function searchHouseholdIds(q: string): Promise<number[]> {
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  const rows = await prisma.$queryRaw<{ id: number }[]>`
    SELECT DISTINCT h.id
    FROM ho_gia_dinh h
    JOIN can_ho c ON c.id = h.can_ho_id
    LEFT JOIN nhan_khau n ON n.ho_gia_dinh_id = h.id
    WHERE c.ma_can_ho ILIKE ${pattern}
       OR h.ma_ho_khau ILIKE ${pattern}
       OR public.immutable_unaccent(n.ho_ten) ILIKE public.immutable_unaccent(${pattern})`;
  return rows.map((r) => r.id);
}

export async function listHouseholds(q: z.infer<typeof listHouseholdsQuery>) {
  const where: Prisma.HoGiaDinhWhereInput = {
    ...(q.status !== "ALL" ? { trangThai: q.status } : {}),
    ...(q.apartmentCode ? { canHo: { maCanHo: { equals: q.apartmentCode, mode: "insensitive" } } } : {}),
    ...(q.q ? { id: { in: await searchHouseholdIds(q.q) } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.hoGiaDinh.count({ where }),
    prisma.hoGiaDinh.findMany({
      where,
      include: householdInclude,
      orderBy: [{ canHo: { maCanHo: "asc" } }, { id: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toHousehold) };
}

async function membersOf(householdId: number, db: Tx | typeof prisma = prisma) {
  const rows = await db.nhanKhau.findMany({
    where: { hoGiaDinhId: householdId },
    orderBy: [{ isChuHo: "desc" }, { id: "asc" }],
  });
  return rows.map(toMember);
}

export async function getHousehold(id: number, role: Role) {
  const row = await findHousehold(id);
  // Kế toán chỉ cần thông tin hộ và chủ hộ để thu phí, không xem CCCD/ngày sinh của nhân khẩu.
  if (role === "KE_TOAN") return toHousehold(row);
  await refreshResidenceStatuses();
  return { ...toHousehold(row), members: await membersOf(id) };
}

export async function createHousehold(body: z.infer<typeof householdCreateBody>, actorId: number | null) {
  const head = body.headMember;
  checkPerson("headMember.", head.dateOfBirth, head.identityNumber);
  await assertIdentityFree(head.identityNumber, prisma);
  const actor = await existingUserId(actorId);

  try {
    const id = await prisma.$transaction(async (tx) => {
      // Căn hộ có sẵn thì cập nhật diện tích theo dữ liệu mới nhất; chưa có thì tạo.
      const existing = await tx.canHo.findUnique({ where: { maCanHo: body.apartmentCode } });
      if (existing) {
        const occupied = await tx.hoGiaDinh.findFirst({
          where: { canHoId: existing.id, trangThai: "DANG_O" },
          select: { id: true },
        });
        if (occupied) throw new AppError(409, "APARTMENT_OCCUPIED", "Căn hộ đã có hộ đang ở.");
      }
      const apartment = existing
        ? await tx.canHo.update({ where: { id: existing.id }, data: { dienTich: body.areaM2 } })
        : await tx.canHo.create({ data: { maCanHo: body.apartmentCode, dienTich: body.areaM2 } });

      const household = await tx.hoGiaDinh.create({
        data: {
          canHoId: apartment.id,
          maHoKhau: await nextHouseholdCode(tx, body.apartmentCode),
          ngayChuyenDen: parseDateOnly(body.moveInDate),
          trangThai: "DANG_O",
          nhanKhau: {
            create: {
              hoTen: head.fullName,
              ngaySinh: parseDateOnly(head.dateOfBirth),
              gioiTinh: head.gender,
              soCccd: head.identityNumber ?? null,
              quanHeChuHo: HEAD_RELATIONSHIP,
              isChuHo: true,
              trangThai: "THUONG_TRU",
            },
          },
        },
      });

      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "CREATE",
          tenBang: "ho_gia_dinh",
          banGhiId: household.id,
          duLieuMoi: {
            apartmentCode: body.apartmentCode,
            areaM2: body.areaM2,
            moveInDate: body.moveInDate,
            headOfHouseholdName: head.fullName,
          },
        },
        tx,
      );
      return household.id;
    });
    return { ...toHousehold(await findHousehold(id)), members: await membersOf(id) };
  } catch (err) {
    mapUniqueViolation(err);
  }
}

export async function updateHousehold(id: number, body: z.infer<typeof householdUpdateBody>, actorId: number | null) {
  const row = await findHousehold(id);
  assertHouseholdActive(row);
  const actor = await existingUserId(actorId);
  const before = toHousehold(row);

  await prisma.$transaction(async (tx) => {
    // Diện tích thuộc về căn hộ. Các kỳ phải nộp đã lập lưu sẵn số tiền nên không bị ảnh hưởng.
    if (body.areaM2 !== undefined) {
      await tx.canHo.update({ where: { id: row.canHoId }, data: { dienTich: body.areaM2 } });
    }
    if (body.moveInDate !== undefined) {
      await tx.hoGiaDinh.update({ where: { id }, data: { ngayChuyenDen: parseDateOnly(body.moveInDate) } });
    }
    await recordAuditLog(
      {
        taiKhoanId: actor,
        hanhDong: "UPDATE",
        tenBang: "ho_gia_dinh",
        banGhiId: id,
        duLieuCu: { areaM2: before.areaM2, moveInDate: before.moveInDate },
        duLieuMoi: body,
      },
      tx,
    );
  });
  return toHousehold(await findHousehold(id));
}

/**
 * Ngừng quản lý hộ = xóa mềm: hộ chuyển sang DA_CHUYEN_DI, nhân khẩu còn ở chuyển sang DA_CHUYEN_DI
 * kèm biến động CHUYEN_DI. Không cho ngừng nếu hộ còn khoản phải nộp chưa đóng đủ.
 */
export async function deleteHousehold(id: number, actorId: number | null) {
  const row = await findHousehold(id);
  if (row.trangThai === "DA_CHUYEN_DI") return; // đã ngừng quản lý trước đó

  const unpaid = await prisma.phiPhaiNop.count({
    where: { hoGiaDinhId: id, trangThai: { in: UNPAID_DUE_STATUSES } },
  });
  if (unpaid > 0) {
    throw new AppError(
      409,
      "HOUSEHOLD_HAS_OUTSTANDING_DEBT",
      `Hộ còn ${unpaid} khoản phí chưa nộp đủ nên không thể ngừng quản lý.`,
      { unpaidDueCount: unpaid },
    );
  }
  const actor = await existingUserId(actorId);

  await prisma.$transaction(async (tx) => {
    const residing = await tx.nhanKhau.findMany({
      where: { hoGiaDinhId: id, trangThai: { in: RESIDING_STATUSES } },
      select: { id: true },
    });
    await tx.hoGiaDinh.update({ where: { id }, data: { trangThai: "DA_CHUYEN_DI" } });
    await tx.nhanKhau.updateMany({
      where: { id: { in: residing.map((m) => m.id) } },
      data: { trangThai: "DA_CHUYEN_DI" },
    });
    // Xe đang gửi của hộ được hủy gửi theo (NV5), để biển số đăng ký lại được ở hộ khác.
    // Xe đăng ký sau hôm nay (đăng ký trước) thì hủy đúng ngày đăng ký để không vi phạm CHECK.
    const cancelledVehicleCount = await tx.$executeRaw`
      UPDATE phuong_tien SET ngay_huy = GREATEST(ngay_dang_ky, ${parseDateOnly(today())}::date)
      WHERE ho_gia_dinh_id = ${id} AND ngay_huy IS NULL`;
    const deactivatedAccountCount = await deactivateResidentAccounts(
      tx,
      { hoGiaDinhId: id },
      actor,
      "Hộ ngừng quản lý",
    );
    // Biến động cần người thực hiện; tài khoản dev không tồn tại thì bỏ qua phần lịch sử này.
    if (actor) {
      await tx.bienDongNhanKhau.createMany({
        data: residing.map((m) => ({
          nhanKhauId: m.id,
          loaiBienDong: "CHUYEN_DI",
          ngayBienDong: parseDateOnly(today()),
          ghiChu: "Hộ ngừng quản lý",
          nguoiThucHienId: actor,
        })),
      });
    }
    await recordAuditLog(
      {
        taiKhoanId: actor,
        hanhDong: "DELETE",
        tenBang: "ho_gia_dinh",
        banGhiId: id,
        duLieuCu: {
          status: "DANG_O",
          residingMemberCount: residing.length,
          activeVehicleCount: cancelledVehicleCount,
          activeResidentAccountCount: deactivatedAccountCount,
        },
        duLieuMoi: { status: "DA_CHUYEN_DI" },
      },
      tx,
    );
  });
}

/* ---------- Nhân khẩu ---------- */

export async function listHouseholdMembers(householdId: number) {
  await findHousehold(householdId);
  await refreshResidenceStatuses();
  return membersOf(householdId);
}

export async function findMember(id: number) {
  const row = await prisma.nhanKhau.findUnique({ where: { id } });
  if (!row) throw notFound("nhân khẩu");
  return row;
}

export async function getMember(id: number) {
  await refreshResidenceStatuses();
  return toMember(await findMember(id));
}

const isHeadRelationship = (s: string) => s.trim().toLowerCase() === HEAD_RELATIONSHIP.toLowerCase();

export async function createMember(
  householdId: number,
  body: z.infer<typeof memberCreateBody>,
  actorId: number | null,
) {
  const household = await findHousehold(householdId);
  assertHouseholdActive(household);
  checkPerson("", body.dateOfBirth, body.identityNumber);
  // Chủ hộ được tạo cùng hộ; đổi chủ hộ qua sự kiện DOI_CHU_HO.
  if (isHeadRelationship(body.relationshipToHead)) {
    throw fieldError("relationshipToHead", "Hộ đã có chủ hộ. Đổi chủ hộ qua biến động DOI_CHU_HO.");
  }
  const event = body.registrationEvent;
  if (event) {
    if (event.eventDate > today()) throw fieldError("registrationEvent.eventDate", "Ngày biến động không được ở tương lai.");
    if (event.eventDate < body.dateOfBirth) {
      throw fieldError("registrationEvent.eventDate", "Ngày biến động không được trước ngày sinh.");
    }
  }
  await assertIdentityFree(body.identityNumber, prisma);
  const actor = await existingUserId(actorId);
  if (event && !actor) {
    throw fieldError("registrationEvent", "Không xác định được tài khoản thực hiện để ghi biến động.");
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const member = await tx.nhanKhau.create({
        data: {
          hoGiaDinhId: householdId,
          hoTen: body.fullName,
          ngaySinh: parseDateOnly(body.dateOfBirth),
          gioiTinh: body.gender,
          soCccd: body.identityNumber ?? null,
          quanHeChuHo: body.relationshipToHead,
          isChuHo: false,
          trangThai: "THUONG_TRU",
        },
      });
      if (event) {
        await tx.bienDongNhanKhau.create({
          data: {
            nhanKhauId: member.id,
            loaiBienDong: event.eventType,
            ngayBienDong: parseDateOnly(event.eventDate),
            ghiChu: event.note ?? null,
            nguoiThucHienId: actor!,
          },
        });
      }
      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "CREATE",
          tenBang: "nhan_khau",
          banGhiId: member.id,
          duLieuMoi: {
            householdId,
            fullName: body.fullName,
            relationshipToHead: body.relationshipToHead,
            ...(event ? { registrationEvent: event.eventType } : {}),
          },
        },
        tx,
      );
      return member;
    });
    return toMember(created);
  } catch (err) {
    mapUniqueViolation(err);
  }
}

export async function updateMember(id: number, body: z.infer<typeof memberUpdateBody>, actorId: number | null) {
  const row = await findMember(id);
  const before = toMember(row);
  const next = {
    dateOfBirth: body.dateOfBirth ?? before.dateOfBirth,
    identityNumber: body.identityNumber === undefined ? before.identityNumber : body.identityNumber,
  };
  // Chỉ kiểm tra khi đổi ngày sinh/CCCD, để dữ liệu cũ thiếu CCCD vẫn sửa được họ tên, quan hệ.
  if (body.dateOfBirth !== undefined || body.identityNumber !== undefined) {
    checkPerson("", next.dateOfBirth, next.identityNumber);
  }

  if (body.relationshipToHead !== undefined) {
    // Giữ đúng một chủ hộ: không đổi quan hệ của chủ hộ, không ai khác được ghi là "Chủ hộ".
    if (row.isChuHo && !isHeadRelationship(body.relationshipToHead)) {
      throw fieldError("relationshipToHead", "Không đổi quan hệ của chủ hộ. Đổi chủ hộ qua biến động DOI_CHU_HO.");
    }
    if (!row.isChuHo && isHeadRelationship(body.relationshipToHead)) {
      throw fieldError("relationshipToHead", "Hộ đã có chủ hộ. Đổi chủ hộ qua biến động DOI_CHU_HO.");
    }
  }
  if (body.identityNumber) await assertIdentityFree(body.identityNumber, prisma, id);
  const actor = await existingUserId(actorId);

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const member = await tx.nhanKhau.update({
        where: { id },
        data: {
          ...(body.fullName !== undefined ? { hoTen: body.fullName } : {}),
          ...(body.dateOfBirth !== undefined ? { ngaySinh: parseDateOnly(body.dateOfBirth) } : {}),
          ...(body.gender !== undefined ? { gioiTinh: body.gender } : {}),
          ...(body.identityNumber !== undefined ? { soCccd: body.identityNumber } : {}),
          ...(body.relationshipToHead !== undefined ? { quanHeChuHo: body.relationshipToHead } : {}),
        },
      });
      const changed = Object.keys(body) as (keyof typeof body)[];
      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "UPDATE",
          tenBang: "nhan_khau",
          banGhiId: id,
          duLieuCu: Object.fromEntries(changed.map((k) => [k, before[k]])),
          duLieuMoi: body,
        },
        tx,
      );
      return member;
    });
    return toMember(updated);
  } catch (err) {
    mapUniqueViolation(err);
  }
}
