/**
 * Mô hình dữ liệu của Tổng quan tài chính (Kế toán, Trưởng BQT).
 * Hai nguồn cùng trả về mô hình này: useDemoFinance (dữ liệu mẫu) và useLiveFinance (API).
 * Số liệu để dạng thô (đồng, số căn); FinanceOverview lo phần định dạng hiển thị.
 */

/** Một kỳ thu trên biểu đồ 6 kỳ. */
export interface FinancePeriodPoint {
  /** 2026-11 */
  key: string
  /** 11/26 */
  label: string
  due: number
  collected: number
  isCurrent: boolean
}

/** Hộ còn thiếu tiền của kỳ hiện tại (danh sách cần nhắc nộp). */
export interface RemindRow {
  /** null ở chế độ demo */
  householdId: number | null
  apartmentCode: string
  headName: string
  remain: number
  /** true = nộp thiếu, false = chưa nộp đồng nào */
  partial: boolean
}

/** Hộ nợ các kỳ đã qua. */
export interface OverdueRow {
  householdId: number | null
  apartmentCode: string
  headName: string
  remain: number
  /** Số kỳ còn nợ */
  periodCount: number
  /** Kỳ nợ cũ nhất, dạng 08/2026 */
  oldestPeriodLabel: string
}

export interface CalendarDay {
  /** YYYY-MM-DD */
  key: string
  day: number
  /** T2…T7, CN */
  dow: string
  isToday: boolean
  dot: 'due' | 'remind' | null
  /** Chú thích khi rê chuột */
  title: string
}

export interface FinanceModel {
  /** Đang tải lần đầu (chưa có số liệu nào để hiện) */
  loading: boolean
  error: string | null

  /** "Thứ Hai 16/11/2026" */
  todayLabel: string

  /** Kỳ thu hiện tại */
  period: {
    key: string
    /** 11/2026 */
    label: string
    /** Hạn nộp dạng 15/11/2026; null nếu chưa lập phí */
    dueDateLabel: string | null
    /** Số ngày đã quá hạn (âm = còn bao nhiêu ngày); null nếu chưa có hạn */
    daysPastDue: number | null
  }

  /** Số liệu kỳ hiện tại */
  current: {
    due: number
    collected: number
    /** Số hộ có khoản phải nộp trong kỳ */
    householdsTotal: number
    paidFull: number
    partial: number
    unpaid: number
  }

  /** Kỳ liền trước, để so sánh; null nếu không có dữ liệu */
  previous: {
    label: string
    /** Tỷ lệ thu 0–1 */
    collectionRate: number | null
    paidFull: number | null
  } | null

  /** Thu trong ngày hôm nay */
  today: {
    collected: number
    receiptCount: number
  }

  /** 6 kỳ gần nhất, kỳ cuối là kỳ hiện tại */
  periods: FinancePeriodPoint[]

  /** Hộ còn thiếu tiền kỳ hiện tại, đã sắp nhiều tiền nhất trước */
  remindRows: RemindRow[]

  /** Nợ các kỳ đã qua */
  overdue: {
    sum: number
    /** Đã sắp: nhiều kỳ nợ nhất trước, rồi nhiều tiền nhất */
    rows: OverdueRow[]
    threePlusSum: number
    threePlusCount: number
  }

  /** Tuần hiện tại (7 ngày, hôm nay ở giữa) */
  calendar: {
    monthLabel: string
    days: CalendarDay[]
  }

  /** Kỳ kế tiếp, cho các thẻ "Sắp tới" */
  nextPeriod: {
    label: string
    /** Ngày sinh phí, dạng 01/12 */
    generateOnLabel: string
  }

  /** apartmentCode → đã gửi nhắc trong phiên này */
  reminded: Record<string, boolean>
  /** Gửi nhắc nộp cho một hộ (chỉ Kế toán dùng) */
  remind: (row: RemindRow) => Promise<void>
}
