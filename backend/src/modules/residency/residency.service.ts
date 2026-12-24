import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError } from "../../lib/errors.js";
import { parseDateOnly, today, toDateOnly } from "../../lib/dates.js";
import {
  assertHouseholdActive,
  assertIdentityFree,
  checkPerson,
  deactivateResidentAccounts,
  existingUserId,
  fieldError,
  findHousehold,
  findMember,
  HEAD_RELATIONSHIP,
  mapUniqueViolation,
  refreshResidenceStatuses,
} from "../households/households.service.js";
import type {
  listResidenceRecordsQuery,
  memberEventCreateBody,
  residenceRecordCreateBody,
} from "./residency.schema.js";

const GONE_STATUSES = ["DA_CHUYEN_DI", "DA_QUA_DOI"];
const FORMER_HEAD_RELATIONSHIP = "Chủ hộ cũ";
const TEMP_RESIDENT_RELATIONSHIP = "Người tạm trú";

const headReplacementRequired = (message: string) => new AppError(409, "HEAD_REPLACEMENT_REQUIRED", message);

/* ---------- Biến động nhân khẩu (US10) ---------- */

const eventInclude = { nguoiThucHien: { select: { hoTen: true } } } as const;
type EventRow = Prisma.BienDongNhanKhauGetPayload<{ include: typeof eventInclude }>;

function toEvent(row: EventRow) {
  return {
    id: row.id,
    memberId: row.nhanKhauId,
    eventType: row.loaiBienDong as "SINH_MOI" | "CHUYEN_DEN" | "CHUYEN_DI" | "QUA_DOI" | "DOI_CHU_HO",
    eventDate: toDateOnly(row.ngayBienDong),
    note: row.ghiChu ?? "",
    newHeadMemberId: row.chuHoMoiId,
    recordedBy: row.nguoiThucHienId,
    recordedByName: row.nguoiThucHien.hoTen,
    createdAt: row.ngayTao.toISOString(),
  };
}

export async function listMemberEvents(memberId: number) {
  await findMember(memberId);
  const rows = await prisma.bienDongNhanKhau.findMany({
    where: { nhanKhauId: memberId },
    include: eventInclude,
    orderBy: [{ ngayBienDong: "asc" }, { id: "asc" }],
  });
  return rows.map(toEvent);
}

export async function createMemberEvent(
  memberId: number,
  body: z.infer<typeof memberEventCreateBody>,
  actorId: number | null,
) {
  const member = await findMember(memberId);
  assertHouseholdActive(await findHousehold(member.hoGiaDinhId));

  if (GONE_STATUSES.includes(member.trangThai)) {
    throw fieldError("eventType", "Nhân khẩu đã chuyển đi hoặc đã qua đời.");
  }
  if (body.eventDate > today()) throw fieldError("eventDate", "Ngày biến động không được ở tương lai.");
  if (body.eventDate < toDateOnly(member.ngaySinh)) {
    throw fieldError("eventDate", "Ngày biến động không được trước ngày sinh.");
  }
  if (body.eventType === "DOI_CHU_HO" && !member.isChuHo) {
    throw fieldError("eventType", "Chỉ ghi đổi chủ hộ cho chủ hộ hiện tại.");
  }
  if (!member.isChuHo && body.newHeadMemberId !== undefined) {
    throw fieldError("newHeadMemberId", "Chỉ chọn chủ hộ mới khi biến động của chủ hộ.");
  }

  // Chủ hộ chuyển đi, qua đời hoặc đổi chủ hộ: hộ phải có ngay chủ hộ mới đang thường trú.
  let newHeadId: number | null = null;
  if (member.isChuHo) {
    if (body.newHeadMemberId === undefined) {
      throw headReplacementRequired("Cần chọn chủ hộ mới (nhân khẩu thường trú cùng hộ).");
    }
    const newHead = await prisma.nhanKhau.findUnique({ where: { id: body.newHeadMemberId } });
    if (
      !newHead ||
      newHead.id === member.id ||
      newHead.hoGiaDinhId !== member.hoGiaDinhId ||
      newHead.trangThai !== "THUONG_TRU"
    ) {
      throw headReplacementRequired("Chủ hộ mới phải là nhân khẩu khác đang thường trú cùng hộ.");
    }
    newHeadId = newHead.id;
  }

  // nguoi_thuc_hien_id NOT NULL: biến động luôn phải có người ghi nhận.
  const actor = await existingUserId(actorId);
  if (!actor) throw new AppError(403, "FORBIDDEN", "Không xác định được tài khoản ghi nhận biến động.");

  const event = await prisma.$transaction(async (tx) => {
    if (body.eventType === "CHUYEN_DI" || body.eventType === "QUA_DOI") {
      await tx.nhanKhau.update({
        where: { id: member.id },
        data: { trangThai: body.eventType === "CHUYEN_DI" ? "DA_CHUYEN_DI" : "DA_QUA_DOI" },
      });
      await deactivateResidentAccounts(
        tx,
        { nhanKhauId: member.id },
        actor,
        body.eventType === "CHUYEN_DI" ? "Nhân khẩu chuyển đi" : "Nhân khẩu qua đời",
      );
    }
    if (newHeadId !== null) {
      // Bỏ cờ chủ hộ cũ trước, đặt chủ hộ mới sau (partial unique index uq_nhan_khau_chu_ho).
      await tx.nhanKhau.update({
        where: { id: member.id },
        data: { isChuHo: false, quanHeChuHo: FORMER_HEAD_RELATIONSHIP },
      });
      await tx.nhanKhau.update({
        where: { id: newHeadId },
        data: { isChuHo: true, quanHeChuHo: HEAD_RELATIONSHIP },
      });
    }
    const created = await tx.bienDongNhanKhau.create({
      data: {
        nhanKhauId: member.id,
        loaiBienDong: body.eventType,
        ngayBienDong: parseDateOnly(body.eventDate),
        ghiChu: body.note,
        chuHoMoiId: newHeadId,
        nguoiThucHienId: actor,
      },
      include: eventInclude,
    });
    await recordAuditLog(
      {
        taiKhoanId: actor,
        hanhDong: "CREATE",
        tenBang: "bien_dong_nhan_khau",
        banGhiId: created.id,
        duLieuCu: { memberStatus: member.trangThai, isHouseholdHead: member.isChuHo },
        duLieuMoi: { memberId: member.id, ...body },
      },
      tx,
    );
    return created;
  });
  return toEvent(event);
}

/* ---------- Tạm trú, tạm vắng (US11) ---------- */

const recordInclude = { nhanKhau: { select: { hoTen: true, hoGiaDinhId: true } } } as const;
type RecordRow = Prisma.TamTruTamVangGetPayload<{ include: typeof recordInclude }>;

function toRecord(row: RecordRow) {
  return {
    id: row.id,
    type: row.loaiKhaiBao as "TAM_TRU" | "TAM_VANG",
    householdId: row.nhanKhau.hoGiaDinhId,
    memberId: row.nhanKhauId,
    personName: row.nhanKhau.hoTen,
    startDate: toDateOnly(row.tuNgay),
    endDate: toDateOnly(row.denNgay),
    reason: row.lyDo ?? "",
    ...(row.diaChiLienQuan ? { destinationOrPermanentAddress: row.diaChiLienQuan } : {}),
    createdAt: row.ngayTao.toISOString(),
  };
}

export async function listResidenceRecords(q: z.infer<typeof listResidenceRecordsQuery>) {
  await refreshResidenceStatuses();
  const now = parseDateOnly(today());
  // Điều kiện trên nhân khẩu gộp chung một khóa `nhanKhau` (spread hai lần sẽ ghi đè nhau).
  const memberWhere: Prisma.NhanKhauWhereInput = {
    ...(q.householdId ? { hoGiaDinhId: q.householdId } : {}),
    // "Còn hiệu lực" chỉ tính người còn ở, thuộc hộ đang ở: đăng ký của người đã chuyển đi/qua đời
    // vẫn giữ ngày kết thúc cũ trong lịch sử nhưng không còn ý nghĩa.
    ...(q.currentOnly ? { trangThai: { notIn: GONE_STATUSES }, hoGiaDinh: { trangThai: "DANG_O" } } : {}),
  };
  const where: Prisma.TamTruTamVangWhereInput = {
    ...(q.type ? { loaiKhaiBao: q.type } : {}),
    ...(q.memberId ? { nhanKhauId: q.memberId } : {}),
    ...(Object.keys(memberWhere).length > 0 ? { nhanKhau: memberWhere } : {}),
    ...(q.currentOnly ? { tuNgay: { lte: now }, denNgay: { gte: now } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.tamTruTamVang.count({ where }),
    prisma.tamTruTamVang.findMany({
      where,
      include: recordInclude,
      orderBy: [{ tuNgay: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toRecord) };
}

export async function createResidenceRecord(body: z.infer<typeof residenceRecordCreateBody>, actorId: number | null) {
  assertHouseholdActive(await findHousehold(body.householdId));

  if (body.memberId !== undefined) {
    const member = await findMember(body.memberId);
    if (member.hoGiaDinhId !== body.householdId) throw fieldError("memberId", "Nhân khẩu không thuộc hộ này.");
    if (GONE_STATUSES.includes(member.trangThai)) {
      throw fieldError("memberId", "Nhân khẩu đã chuyển đi hoặc đã qua đời.");
    }
    // Tạm trú với người có hồ sơ = gia hạn cho người đang tạm trú; người thường trú không tạm trú tại chính hộ mình.
    if (body.type === "TAM_TRU" && member.trangThai !== "TAM_TRU") {
      throw fieldError("memberId", "Chỉ gia hạn tạm trú cho người đang tạm trú. Người mới đến dùng newPerson.");
    }
    if (body.type === "TAM_VANG" && member.trangThai === "TAM_TRU") {
      throw fieldError("memberId", "Người tạm trú không đăng ký tạm vắng tại hộ này.");
    }
    if (body.startDate < toDateOnly(member.ngaySinh)) {
      throw fieldError("startDate", "Ngày bắt đầu không được trước ngày sinh.");
    }
    // Không cho hai bản ghi cùng loại của một người chồng lên nhau về thời gian.
    const overlap = await prisma.tamTruTamVang.findFirst({
      where: {
        nhanKhauId: member.id,
        loaiKhaiBao: body.type,
        tuNgay: { lte: parseDateOnly(body.endDate) },
        denNgay: { gte: parseDateOnly(body.startDate) },
      },
    });
    if (overlap) {
      throw fieldError(
        "startDate",
        `Đã có bản ghi từ ${toDateOnly(overlap.tuNgay)} đến ${toDateOnly(overlap.denNgay)} trùng thời gian.`,
      );
    }
  } else {
    const p = body.newPerson!;
    checkPerson("newPerson.", p.dateOfBirth, p.identityNumber);
    if (body.startDate < p.dateOfBirth) throw fieldError("startDate", "Ngày bắt đầu không được trước ngày sinh.");
    await assertIdentityFree(p.identityNumber, prisma);
  }
  const actor = await existingUserId(actorId);

  try {
    const record = await prisma.$transaction(async (tx) => {
      // Người tạm trú chưa có hồ sơ: tạo nhân khẩu TAM_TRU gắn vào hộ (không phải chủ hộ).
      const memberId =
        body.memberId ??
        (
          await tx.nhanKhau.create({
            data: {
              hoGiaDinhId: body.householdId,
              hoTen: body.newPerson!.fullName,
              ngaySinh: parseDateOnly(body.newPerson!.dateOfBirth),
              gioiTinh: body.newPerson!.gender,
              soCccd: body.newPerson!.identityNumber ?? null,
              quanHeChuHo: TEMP_RESIDENT_RELATIONSHIP,
              isChuHo: false,
              trangThai: "TAM_TRU",
            },
          })
        ).id;

      const created = await tx.tamTruTamVang.create({
        data: {
          nhanKhauId: memberId,
          loaiKhaiBao: body.type,
          tuNgay: parseDateOnly(body.startDate),
          denNgay: parseDateOnly(body.endDate),
          lyDo: body.reason,
          diaChiLienQuan: body.destinationOrPermanentAddress || null,
        },
        include: recordInclude,
      });
      // Tạm vắng có hiệu lực từ hôm nay thì nhân khẩu chuyển sang TAM_VANG ngay.
      await refreshResidenceStatuses(tx);
      await recordAuditLog(
        {
          taiKhoanId: actor,
          hanhDong: "CREATE",
          tenBang: "tam_tru_tam_vang",
          banGhiId: created.id,
          duLieuMoi: {
            type: body.type,
            householdId: body.householdId,
            memberId,
            newPerson: body.newPerson !== undefined,
            startDate: body.startDate,
            endDate: body.endDate,
          },
        },
        tx,
      );
      return created;
    });
    return toRecord(record);
  } catch (err) {
    mapUniqueViolation(err);
  }
}
