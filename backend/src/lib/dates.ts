// Ngày trong API là chuỗi YYYY-MM-DD; trong DB là cột DATE (Prisma trả Date lúc 00:00 UTC).
export const toDateOnly = (d: Date) => d.toISOString().slice(0, 10);
export const parseDateOnly = (s: string) => new Date(`${s}T00:00:00.000Z`);
export const today = () => toDateOnly(new Date());

/* ---------- Kỳ thu YYYY-MM ---------- */

// Giờ Việt Nam (UTC+7, không có giờ mùa hè): ngày thu, kỳ thu đều tính theo giờ này.
const VN_OFFSET = "+07:00";

/** Ngày cuối của kỳ, dạng YYYY-MM-DD (2026-02 → 2026-02-28). */
export function lastDayOfMonth(month: string): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  // Ngày 0 của tháng sau = ngày cuối tháng này
  return toDateOnly(new Date(Date.UTC(y, m, 0)));
}

/** Khoảng thời gian [start, end) của kỳ theo giờ Việt Nam, để lọc cột TIMESTAMPTZ. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return {
    start: new Date(`${month}-01T00:00:00${VN_OFFSET}`),
    end: new Date(`${next}-01T00:00:00${VN_OFFSET}`),
  };
}
