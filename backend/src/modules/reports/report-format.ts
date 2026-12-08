import type { PeriodType } from "../stats/stats.schema.js";

export const REPORT_TITLE = "BÁO CÁO THU PHÍ CHUNG CƯ BLUEMOON";

export const PERIOD_NAME: Record<PeriodType, string> = { MONTH: "tháng", QUARTER: "quý", YEAR: "năm" };

/** YYYY-MM-DD → dd/mm/yyyy */
export const dmy = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Ngày giờ lập báo cáo theo giờ Việt Nam: dd/mm/yyyy HH:mm */
export function dateTimeVN(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

export const reportPeriodText = (from: string, to: string, type: PeriodType) =>
  `${dmy(from)} – ${dmy(to)} (theo ${PERIOD_NAME[type]})`;

/** Tỷ lệ % của một kỳ, làm tròn xuống 2 chữ số thập phân (cùng quy tắc với collectionRate của /api/stats). */
export const periodRate = (collected: number, due: number) =>
  due ? Math.floor((collected * 10000) / due) / 100 : 0;
