import { prisma } from "../../lib/db.js";
import { parseDateOnly } from "../../lib/dates.js";
import type { PeriodType, StatsQuery } from "./stats.schema.js";

// "2026-12" → "2027-01"
function nextMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

// Kỳ đầu tiên có ngày đầu kỳ >= from: "2026-10-01" → "2026-10", "2026-10-15" → "2026-11"
function firstMonthFrom(from: string): string {
  const month = from.slice(0, 7);
  return from.endsWith("-01") ? month : nextMonth(month);
}

// Nhãn kỳ theo spec: 2026-11 (MONTH), 2026-Q4 (QUARTER), 2026 (YEAR)
function periodLabel(kyThu: string, type: PeriodType): string {
  const [y, m] = kyThu.split("-");
  if (type === "YEAR") return y;
  if (type === "QUARTER") return `${y}-Q${Math.ceil(Number(m) / 3)}`;
  return kyThu;
}

// Tỷ lệ % với 2 chữ số thập phân, tính bằng BigInt rồi mới đổi sang number
function rate(collected: bigint, due: bigint): number {
  if (due === 0n) return 0;
  return Number((collected * 10000n) / due) / 100;
}

export async function getStatistics(q: StatsQuery) {
  const minMonth = firstMonthFrom(q.from);
  const maxMonth = q.to.slice(0, 7);

  const dues = await prisma.phiPhaiNop.findMany({
    where: { kyThu: { gte: minMonth, lte: maxMonth } },
    select: {
      hoGiaDinhId: true,
      khoanThuId: true,
      kyThu: true,
      soTienPhaiNop: true,
      soTienDaNop: true,
      khoanThu: { select: { tenKhoanThu: true } },
    },
  });

  let totalDue = 0n;
  let totalCollected = 0n;
  const byFee = new Map<number, { feeName: string; due: bigint; collected: bigint; households: Map<number, boolean> }>();
  const byPeriod = new Map<string, { due: bigint; collected: bigint }>();
  // hoGiaDinhId → true nếu hộ đã nộp đủ MỌI khoản trong khoảng thống kê
  const householdPaid = new Map<number, boolean>();

  // Tạo sẵn mọi kỳ trong khoảng, để biểu đồ vẫn có điểm 0 ở kỳ chưa lập phí
  for (let m = minMonth; m <= maxMonth; m = nextMonth(m)) {
    byPeriod.set(periodLabel(m, q.periodType), { due: 0n, collected: 0n });
  }

  for (const d of dues) {
    const paidInFull = d.soTienDaNop >= d.soTienPhaiNop;
    totalDue += d.soTienPhaiNop;
    totalCollected += d.soTienDaNop;

    const fee = byFee.get(d.khoanThuId) ?? {
      feeName: d.khoanThu.tenKhoanThu, due: 0n, collected: 0n, households: new Map(),
    };
    fee.due += d.soTienPhaiNop;
    fee.collected += d.soTienDaNop;
    fee.households.set(d.hoGiaDinhId, (fee.households.get(d.hoGiaDinhId) ?? true) && paidInFull);
    byFee.set(d.khoanThuId, fee);

    const period = byPeriod.get(periodLabel(d.kyThu, q.periodType))!;
    period.due += d.soTienPhaiNop;
    period.collected += d.soTienDaNop;

    householdPaid.set(d.hoGiaDinhId, (householdPaid.get(d.hoGiaDinhId) ?? true) && paidInFull);
  }

  const countTrue = (m: Map<number, boolean>) => [...m.values()].filter(Boolean).length;

  // Ngày thu trong [from, to]: lấy từ 00:00 ngày from đến trước 00:00 ngày sau to
  const toExclusive = parseDateOnly(q.to);
  toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);

  const lines = await prisma.chiTietPhieuThu.findMany({
    where: {
      dotDongGopId: { not: null },
      phieuThu: { trangThai: "HOP_LE", ngayThu: { gte: parseDateOnly(q.from), lt: toExclusive } },
    },
    select: {
      soTien: true,
      dotDongGopId: true,
      dotDongGop: { select: { tenDot: true } },
      phieuThu: { select: { hoGiaDinhId: true } },
    },
  });

  const byCampaign = new Map<number, { campaignName: string; total: bigint; households: Set<number> }>();
  for (const l of lines) {
    const c = byCampaign.get(l.dotDongGopId!) ?? {
      campaignName: l.dotDongGop!.tenDot, total: 0n, households: new Set<number>(),
    };
    c.total += l.soTien;
    c.households.add(l.phieuThu.hoGiaDinhId);
    byCampaign.set(l.dotDongGopId!, c);
  }

  return {
    periodType: q.periodType,
    from: q.from,
    to: q.to,
    totals: {
      amountDue: Number(totalDue),
      amountCollected: Number(totalCollected),
      amountRemaining: Number(totalDue - totalCollected),
      collectionRate: rate(totalCollected, totalDue),
      householdsPaid: countTrue(householdPaid),
      householdsTotal: householdPaid.size,
    },
    byFee: [...byFee].map(([feeId, f]) => ({
      feeId,
      feeName: f.feeName,
      amountDue: Number(f.due),
      amountCollected: Number(f.collected),
      amountRemaining: Number(f.due - f.collected),
      collectionRate: rate(f.collected, f.due),
      householdsPaid: countTrue(f.households),
    })),
    byCampaign: [...byCampaign].map(([campaignId, c]) => ({
      campaignId,
      campaignName: c.campaignName,
      totalAmount: Number(c.total),
      householdsContributed: c.households.size,
    })),
    byPeriod: [...byPeriod].map(([period, p]) => ({
      period,
      amountDue: Number(p.due),
      amountCollected: Number(p.collected),
    })),
  };
}
