import type { Prisma } from "../../../generated/prisma/client.js";
import type { z } from "zod";
import { prisma } from "../../lib/db.js";
import { recordAuditLog } from "../../lib/audit.js";
import { AppError, notFound } from "../../lib/errors.js";
import { monthRange } from "../../lib/dates.js";
import { amountInWords } from "../../lib/money-words.js";
import { dueStatusOf, existingUserId } from "../dues/dues.service.js";
import type {
  householdReceiptHistoryQuery,
  listReceiptsQuery,
  receiptCreateBody,
} from "./receipts.schema.js";

type Tx = Prisma.TransactionClient;

// Cho phép đồng hồ máy khách chạy nhanh hơn máy chủ một chút khi gửi paidAt.
const CLOCK_SKEW_MS = 60_000;
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/* ---------- Chuyển dòng DB thành dạng API (doc/swagger.yaml) ---------- */

// Phiếu thu phí bắt buộc = phiếu có ít nhất một dòng trả cho phi_phai_nop.
// Phiếu chỉ gồm đóng góp tự nguyện (dot_dong_gop) thuộc API /api/contributions.
const isFeeReceipt: Prisma.PhieuThuWhereInput = {
  chiTietPhieuThu: { some: { phiPhaiNopId: { not: null } } },
};

const receiptInclude = {
  hoGiaDinh: { select: { canHo: { select: { maCanHo: true } } } },
  nguoiThu: { select: { hoTen: true } },
  chiTietPhieuThu: {
    where: { phiPhaiNopId: { not: null } },
    orderBy: { id: "asc" },
    include: { phiPhaiNop: { select: { kyThu: true, khoanThu: { select: { tenKhoanThu: true } } } } },
  },
} as const;
type ReceiptRow = Prisma.PhieuThuGetPayload<{ include: typeof receiptInclude }>;

function toReceipt(row: ReceiptRow) {
  return {
    id: row.id,
    receiptNumber: row.soPhieu,
    householdId: row.hoGiaDinhId,
    apartmentCode: row.hoGiaDinh.canHo.maCanHo,
    payerName: row.nguoiNopTien,
    paidAt: row.ngayThu.toISOString(),
    collectedBy: row.nguoiThuId,
    collectedByName: row.nguoiThu.hoTen,
    totalAmount: Number(row.tongTien),
    amountInWords: amountInWords(row.tongTien),
    ...(row.ghiChu ? { note: row.ghiChu } : {}),
    status: row.trangThai as "HOP_LE" | "DA_HUY",
    cancelledAt: row.ngayHuy?.toISOString() ?? null,
    cancellationReason: row.lyDoHuy ?? null,
    printCount: row.soLanIn,
    items: row.chiTietPhieuThu.map((c) => ({
      dueId: c.phiPhaiNopId!,
      feeName: c.phiPhaiNop!.khoanThu.tenKhoanThu,
      month: c.phiPhaiNop!.kyThu,
      amount: Number(c.soTien),
    })),
  };
}

async function findReceipt(id: number, db: Tx | typeof prisma = prisma) {
  const row = await db.phieuThu.findFirst({ where: { id, ...isFeeReceipt }, include: receiptInclude });
  if (!row) throw notFound("phiếu thu");
  return row;
}

const fieldError = (field: string, message: string, code = "VALIDATION_ERROR") =>
  new AppError(400, code, "Dữ liệu đầu vào không hợp lệ.", { fields: [{ field, message }] });

/* ---------- Tra cứu ---------- */

export async function listReceipts(q: z.infer<typeof listReceiptsQuery>) {
  const range = q.month ? monthRange(q.month) : null;
  const where: Prisma.PhieuThuWhereInput = {
    ...isFeeReceipt,
    ...(q.householdId ? { hoGiaDinhId: q.householdId } : {}),
    ...(q.status ? { trangThai: q.status } : {}),
    ...(q.collectedBy ? { nguoiThuId: q.collectedBy } : {}),
    ...(range ? { ngayThu: { gte: range.start, lt: range.end } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.phieuThu.count({ where }),
    prisma.phieuThu.findMany({
      where,
      include: receiptInclude,
      orderBy: [{ ngayThu: "desc" }, { id: "desc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toReceipt) };
}

/* ---------- Lịch sử nộp phí của một hộ (US24) ---------- */

/**
 * Phiếu thu của hộ theo thứ tự thời gian (cũ trước). Phiếu đã hủy vẫn trả về với status DA_HUY
 * để giao diện gắn nhãn "Đã hủy"; phía hiển thị không cộng các phiếu này vào số đã thu.
 */
export async function listHouseholdReceiptHistory(
  householdId: number,
  q: z.infer<typeof householdReceiptHistoryQuery>,
) {
  const household = await prisma.hoGiaDinh.findUnique({ where: { id: householdId }, select: { id: true } });
  if (!household) throw notFound("hộ gia đình");

  const where: Prisma.PhieuThuWhereInput = {
    hoGiaDinhId: householdId,
    // Lọc theo khoản thu: phiếu có ít nhất một dòng trả cho khoản đó.
    chiTietPhieuThu: {
      some: q.feeId ? { phiPhaiNop: { khoanThuId: q.feeId } } : { phiPhaiNopId: { not: null } },
    },
    ...(q.year ? { ngayThu: { gte: monthRange(`${q.year}-01`).start, lt: monthRange(`${q.year + 1}-01`).start } } : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.phieuThu.count({ where }),
    prisma.phieuThu.findMany({
      where,
      include: receiptInclude,
      orderBy: [{ ngayThu: "asc" }, { id: "asc" }],
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
    }),
  ]);
  return { page: q.page, pageSize: q.pageSize, total, items: rows.map(toReceipt) };
}

export async function getReceipt(id: number) {
  return toReceipt(await findReceipt(id));
}

/* ---------- Thu phí và tạo phiếu thu (US18) ---------- */

/** Số phiếu PT-<YYYYMM theo ngày thu>-<số thứ tự>, lấy từ sequence nên không trùng khi thu đồng thời. */
async function nextReceiptNumber(tx: Tx, paidAt: Date) {
  const [{ seq }] = await tx.$queryRaw<[{ seq: bigint }]>`SELECT nextval('phieu_thu_so_seq') AS seq`;
  const yyyymm = new Date(paidAt.getTime() + VN_OFFSET_MS).toISOString().slice(0, 7).replace("-", "");
  return `PT-${yyyymm}-${String(seq).padStart(4, "0")}`;
}

export async function createReceipt(body: z.infer<typeof receiptCreateBody>, userId: number | null) {
  const now = new Date();
  const paidAt = body.paidAt ? new Date(body.paidAt) : now;
  if (paidAt.getTime() > now.getTime() + CLOCK_SKEW_MS) {
    throw fieldError("paidAt", "Ngày thu không được ở tương lai.");
  }

  // nguoi_thu_id là bắt buộc (NOT NULL) nên phải là tài khoản có thật.
  const collector = await existingUserId(userId);
  if (!collector) {
    throw new AppError(403, "FORBIDDEN", "Không xác định được tài khoản người thu.");
  }

  const household = await prisma.hoGiaDinh.findUnique({
    where: { id: body.householdId },
    select: { id: true, nhanKhau: { where: { isChuHo: true }, select: { hoTen: true } } },
  });
  if (!household) throw notFound("hộ gia đình");
  const payerName = body.payerName ?? household.nhanKhau[0]?.hoTen;
  if (!payerName) throw fieldError("payerName", "Hộ chưa có chủ hộ, cần nhập tên người nộp.");

  const dueIds = body.items.map((i) => i.dueId);

  const receiptId = await prisma.$transaction(async (tx) => {
    // Khóa các khoản phải nộp: request thu tiền khác cho cùng khoản phải đợi transaction này xong.
    await tx.$queryRaw`SELECT id FROM phi_phai_nop WHERE id = ANY(${dueIds}::int[]) FOR UPDATE`;
    const dues = new Map(
      (await tx.phiPhaiNop.findMany({ where: { id: { in: dueIds } } })).map((d) => [d.id, d]),
    );

    body.items.forEach((item, i) => {
      const due = dues.get(item.dueId);
      if (!due) throw notFound(`khoản phải nộp #${item.dueId}`);
      if (due.hoGiaDinhId !== body.householdId) {
        throw fieldError(`items.${i}.dueId`, "Khoản phải nộp không thuộc hộ này.");
      }
      const remaining = due.soTienPhaiNop - due.soTienDaNop;
      if (remaining <= 0n) {
        throw new AppError(409, "DUE_ALREADY_PAID", `Khoản phải nộp #${due.id} đã được thanh toán hết.`);
      }
      if (BigInt(item.amount) > remaining) {
        throw fieldError(
          `items.${i}.amount`,
          `Số tiền thu lớn hơn số còn phải nộp (${remaining.toLocaleString("vi-VN")} đ).`,
          "AMOUNT_EXCEEDS_REMAINING",
        );
      }
    });

    const total = body.items.reduce((sum, i) => sum + BigInt(i.amount), 0n);
    const receipt = await tx.phieuThu.create({
      data: {
        soPhieu: await nextReceiptNumber(tx, paidAt),
        hoGiaDinhId: body.householdId,
        nguoiNopTien: payerName,
        tongTien: total,
        ngayThu: paidAt,
        nguoiThuId: collector,
        ghiChu: body.note || null,
        chiTietPhieuThu: {
          create: body.items.map((i) => ({ phiPhaiNopId: i.dueId, soTien: i.amount })),
        },
      },
    });

    for (const item of body.items) {
      const due = dues.get(item.dueId)!;
      const paid = due.soTienDaNop + BigInt(item.amount);
      await tx.phiPhaiNop.update({
        where: { id: due.id },
        data: { soTienDaNop: paid, trangThai: dueStatusOf(due.soTienPhaiNop, paid) },
      });
    }

    await recordAuditLog(
      {
        taiKhoanId: collector,
        hanhDong: "CREATE",
        tenBang: "phieu_thu",
        banGhiId: receipt.id,
        duLieuMoi: {
          receiptNumber: receipt.soPhieu,
          householdId: body.householdId,
          totalAmount: Number(total),
          paidAt: paidAt.toISOString(),
          // Ghi bổ sung phiếu thu của ngày trước (US18: được phép nhưng phải ghi nhật ký)
          backdated: body.paidAt !== undefined && paidAt.getTime() < now.getTime() - CLOCK_SKEW_MS,
          items: body.items,
        },
      },
      tx,
    );
    return receipt.id;
  });

  return getReceipt(receiptId);
}

/* ---------- Hủy phiếu thu sai (US22) ---------- */

export async function cancelReceipt(id: number, reason: string, userId: number | null) {
  await prisma.$transaction(async (tx) => {
    // Khóa phiếu: hai người cùng hủy một phiếu thì người sau thấy DA_HUY.
    await tx.$queryRaw`SELECT id FROM phieu_thu WHERE id = ${id} FOR UPDATE`;
    const receipt = await findReceipt(id, tx);
    if (receipt.trangThai === "DA_HUY") {
      throw new AppError(409, "RECEIPT_ALREADY_CANCELLED", "Phiếu thu đã bị hủy trước đó.");
    }

    // Hoàn lại số đã nộp trên từng khoản phải nộp của phiếu
    const dueIds = receipt.chiTietPhieuThu.map((c) => c.phiPhaiNopId!);
    await tx.$queryRaw`SELECT id FROM phi_phai_nop WHERE id = ANY(${dueIds}::int[]) FOR UPDATE`;
    const dues = new Map(
      (await tx.phiPhaiNop.findMany({ where: { id: { in: dueIds } } })).map((d) => [d.id, d]),
    );
    for (const line of receipt.chiTietPhieuThu) {
      const due = dues.get(line.phiPhaiNopId!)!;
      const paid = due.soTienDaNop - line.soTien;
      await tx.phiPhaiNop.update({
        where: { id: due.id },
        data: { soTienDaNop: paid, trangThai: dueStatusOf(due.soTienPhaiNop, paid) },
      });
      due.soTienDaNop = paid; // phòng khi một phiếu có hai dòng cùng khoản (dữ liệu cũ)
    }

    await tx.phieuThu.update({
      where: { id },
      data: { trangThai: "DA_HUY", lyDoHuy: reason, ngayHuy: new Date() },
    });

    await recordAuditLog(
      {
        taiKhoanId: await existingUserId(userId, tx),
        hanhDong: "CANCEL",
        tenBang: "phieu_thu",
        banGhiId: id,
        duLieuCu: { status: "HOP_LE" },
        duLieuMoi: { status: "DA_HUY", reason, receiptNumber: receipt.soPhieu },
      },
      tx,
    );
  });
  return getReceipt(id);
}

/* ---------- In phiếu thu (US20) ---------- */

/** Tăng số lần in rồi trả dữ liệu phiếu; lần in đầu (printCount = 1) là bản gốc. */
export async function recordPrint(id: number) {
  await findReceipt(id);
  await prisma.phieuThu.update({ where: { id }, data: { soLanIn: { increment: 1 } } });
  return getReceipt(id);
}
