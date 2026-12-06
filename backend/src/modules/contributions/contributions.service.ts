import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { toDateOnly } from "../../lib/dates.js";
import { existingUserId } from "../dues/dues.service.js";
import type { contributionCreateBody, listContributionsQuery } from "./contributions.schema.js";

// Đóng góp tự nguyện (US19) được lưu như phiếu thu: một phieu_thu + một chi_tiet_phieu_thu trỏ tới
// dot_dong_gop. Nhờ vậy dùng chung số phiếu, người thu, hủy mềm. Không tạo phi_phai_nop nên không thành công nợ.

const CLOCK_SKEW_MS = 60_000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Ngày (YYYY-MM-DD) theo giờ Việt Nam của một thời điểm. */
const vnDate = (d: Date) => new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);

const isContribution: Prisma.PhieuThuWhereInput = {
  chiTietPhieuThu: { some: { dotDongGopId: { not: null } } },
};

const contributionInclude = {
  hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } },
  nguoiThu: { select: { hoTen: true } },
  chiTietPhieuThu: {
    where: { dotDongGopId: { not: null } },
    take: 1,
    include: { dotDongGop: { select: { tenDot: true } } },
  },
} as const;
type ContributionRow = Prisma.PhieuThuGetPayload<{ include: typeof contributionInclude }>;

function toContribution(row: ContributionRow) {
  const line = row.chiTietPhieuThu[0]!;
  return {
    id: row.id,
    campaignId: line.dotDongGopId!,
    // Hai trường thêm (ngoài swagger) để giao diện hiện tên đợt và mã căn mà không phải gọi thêm API
    campaignName: line.dotDongGop!.tenDot,
    householdId: row.hoGiaDinhId,
    apartmentCode: row.hoGiaDinh.canHo.maCanHo,
    receiptNumber: row.soPhieu,
    amount: Number(row.tongTien),
    receivedAt: row.ngayThu.toISOString(),
    receivedBy: row.nguoiThuId,
    receivedByName: row.nguoiThu.hoTen,
    ...(row.ghiChu ? { note: row.ghiChu } : {}),
    status: row.trangThai as "HOP_LE" | "DA_HUY",
    cancelledAt: row.ngayHuy?.toISOString() ?? null,
    cancellationReason: row.lyDoHuy ?? null,
  };
}

async function findContribution(id: number, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const row = await db.phieuThu.findFirst({ where: { id, ...isContribution }, include: contributionInclude });
  if (!row) throw notFound("khoản đóng góp");
  return row;
}

export async function listContributions(q: z.infer<typeof listContributionsQuery>) {
  const where: Prisma.PhieuThuWhereInput = {
    ...(q.campaignId
      ? { chiTietPhieuThu: { some: { dotDongGopId: q.campaignId } } }
      : isContribution),
    ...(q.householdId ? { hoGiaDinhId: q.householdId } : {}),
    ...(q.status ? { trangThai: q.status } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.phieuThu.count({ where }),
    prisma.phieuThu.findMany({
      where,
      include: contributionInclude,
      orderBy: [{ ngayThu: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toContribution) };
}

export async function getContribution(id: number) {
  return toContribution(await findContribution(id));
}

export async function createContribution(body: z.infer<typeof contributionCreateBody>, userId: number | null) {
  const now = new Date();
  const receivedAt = body.receivedAt ? new Date(body.receivedAt) : now;
  if (receivedAt.getTime() > now.getTime() + CLOCK_SKEW_MS) {
    throw new AppError(400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", {
      fields: [{ field: "receivedAt", message: "Ngày nhận không được ở tương lai." }],
    });
  }

  const campaign = await prisma.dotDongGop.findUnique({ where: { id: body.campaignId } });
  if (!campaign) throw notFound("đợt đóng góp");

  // So ngày nhận với thời gian của đợt (theo giờ Việt Nam)
  const day = vnDate(receivedAt);
  if (day < toDateOnly(campaign.ngayBatDau)) {
    throw new AppError(409, "CAMPAIGN_NOT_STARTED", "Đợt đóng góp chưa bắt đầu, chưa nhận đóng góp.");
  }
  if (day > toDateOnly(campaign.ngayKetThuc) && !body.confirmAfterEnd) {
    throw new AppError(
      409,
      "CAMPAIGN_CLOSED_CONFIRMATION_REQUIRED",
      "Đợt đóng góp đã kết thúc. Gửi confirmAfterEnd = true để xác nhận vẫn ghi nhận.",
    );
  }

  const household = await prisma.hoGiaDinh.findUnique({
    where: { id: body.householdId },
    select: { maHoKhau: true, nhanKhau: { where: { isChuHo: true }, select: { hoTen: true } } },
  });
  if (!household) throw notFound("hộ gia đình");

  // nguoi_thu_id NOT NULL: phải là tài khoản có thật
  const collector = await existingUserId(userId);
  if (!collector) throw new AppError(403, "FORBIDDEN", "Không xác định được tài khoản người nhận.");

  const id = await prisma.$transaction(async (tx) => {
    const [{ seq }] = await tx.$queryRaw<[{ seq: bigint }]>`SELECT nextval('phieu_thu_so_seq') AS seq`;
    const row = await tx.phieuThu.create({
      data: {
        // PD = phiếu đóng góp, dùng chung dãy số với phiếu thu phí
        soPhieu: `PD-${day.slice(0, 7).replace("-", "")}-${String(seq).padStart(4, "0")}`,
        hoGiaDinhId: body.householdId,
        nguoiNopTien: household.nhanKhau[0]?.hoTen ?? `Hộ ${household.maHoKhau}`,
        tongTien: body.amount,
        ngayThu: receivedAt,
        nguoiThuId: collector,
        ghiChu: body.note || null,
        chiTietPhieuThu: { create: { dotDongGopId: body.campaignId, soTien: body.amount } },
      },
    });
    await recordAuditLog(
      {
        taiKhoanId: collector,
        hanhDong: "CREATE",
        tenBang: "phieu_thu",
        banGhiId: row.id,
        duLieuMoi: {
          kind: "CONTRIBUTION",
          campaignId: body.campaignId,
          householdId: body.householdId,
          amount: body.amount,
          receivedAt: receivedAt.toISOString(),
          afterEnd: day > toDateOnly(campaign.ngayKetThuc),
        },
      },
      tx,
    );
    return row.id;
  });
  return getContribution(id);
}

export async function cancelContribution(id: number, reason: string, userId: number | null) {
  await prisma.$transaction(async (tx) => {
    // Khóa dòng: hai người cùng hủy thì người sau thấy DA_HUY
    await tx.$queryRaw`SELECT id FROM phieu_thu WHERE id = ${id} FOR UPDATE`;
    const row = await findContribution(id, tx);
    if (row.trangThai === "DA_HUY") {
      throw new AppError(409, "CONTRIBUTION_ALREADY_CANCELLED", "Khoản đóng góp đã bị hủy trước đó.");
    }
    await tx.phieuThu.update({ where: { id }, data: { trangThai: "DA_HUY", lyDoHuy: reason, ngayHuy: new Date() } });
    await recordAuditLog(
      {
        taiKhoanId: await existingUserId(userId, tx),
        hanhDong: "CANCEL",
        tenBang: "phieu_thu",
        banGhiId: id,
        duLieuCu: { status: "HOP_LE" },
        duLieuMoi: { kind: "CONTRIBUTION", status: "DA_HUY", reason },
      },
      tx,
    );
  });
  return getContribution(id);
}
