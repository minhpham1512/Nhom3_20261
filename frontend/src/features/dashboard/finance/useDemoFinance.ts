import { useMemo } from 'react'
import { useBlueMoon } from '../../bluemoon/useBlueMoon'
import { BILLING_MONTHS } from '../../bluemoon/seed'
import type { CalendarDay, FinanceModel, FinancePeriodPoint, OverdueRow, RemindRow } from './financeModel'

/** Hai khoản bắt buộc của dữ liệu mẫu (đơn giá × m²). */
const DEMO_FEES = [
  { name: 'Phí dịch vụ', unitPrice: 5000 },
  { name: 'Phí quản lý', unitPrice: 7000 },
]

/** Tuần 13–19/11/2026 của dữ liệu mẫu ("hôm nay" là 16/11). */
const DEMO_WEEK: CalendarDay[] = [
  { key: '2026-11-13', day: 13, dow: 'T6', isToday: false, dot: null, title: '' },
  { key: '2026-11-14', day: 14, dow: 'T7', isToday: false, dot: null, title: '' },
  { key: '2026-11-15', day: 15, dow: 'CN', isToday: false, dot: 'due', title: '15/11: hạn nộp kỳ 11' },
  { key: '2026-11-16', day: 16, dow: 'T2', isToday: true, dot: null, title: 'Hôm nay' },
  { key: '2026-11-17', day: 17, dow: 'T3', isToday: false, dot: null, title: '' },
  { key: '2026-11-18', day: 18, dow: 'T4', isToday: false, dot: 'remind', title: '18/11: nhắc nộp đợt 2' },
  { key: '2026-11-19', day: 19, dow: 'T5', isToday: false, dot: null, title: '' },
]

/** Chỉ số ngày "hôm nay" (16/11) trong các mảng theo ngày của dữ liệu mẫu. */
const DEMO_DAY_INDEX = 15

/** Tổng quan tài chính từ dữ liệu mẫu (chế độ demo). */
export function useDemoFinance(): FinanceModel {
  const {
    households,
    totalAreaM2,
    dueCurrentPeriod,
    paidCurrentPeriod,
    countPaidFull,
    countPartial,
    countUnpaid,
    overdueHouseholds,
    overdueSum,
    overdue3PlusHouseholds,
    overdue3PlusSum,
    receiptsTodayCount,
    priorCollectionRates,
    octoberFullCounts,
    currentDailyCollected,
    remindedApartments,
    remindApartment,
  } = useBlueMoon()

  return useMemo<FinanceModel>(() => {
    // Mỗi kỳ: phải thu = diện tích × tổng đơn giá; đã thu = phải thu − phần còn nợ của kỳ đó.
    const periods: FinancePeriodPoint[] = BILLING_MONTHS.map((m, mi) => {
      const due = DEMO_FEES.reduce((sum, f) => sum + totalAreaM2 * f.unitPrice, 0)
      const remain = households.reduce(
        (sum, h) =>
          sum + h.outstandingItems.filter((x) => x.monthIndex === mi).reduce((s, x) => s + x.remainAmount, 0),
        0,
      )
      return { key: `2026-${m}`, label: `${m}/26`, due, collected: due - remain, isCurrent: mi === BILLING_MONTHS.length - 1 }
    })

    const remindRows: RemindRow[] = households
      .filter((h) => h.k11ComputedStatus !== 'D')
      .sort((a, b) => b.currentPeriodRemain - a.currentPeriodRemain)
      .map((h) => ({
        householdId: null,
        apartmentCode: h.apartmentCode,
        headName: h.headOfHouseholdName,
        remain: h.currentPeriodRemain,
        partial: h.k11ComputedStatus === 'T',
      }))

    const overdueRows: OverdueRow[] = overdueHouseholds
      .slice()
      .sort((a, b) => b.overduePeriodCount - a.overduePeriodCount || b.overdueRemain - a.overdueRemain)
      .map((h) => ({
        householdId: null,
        apartmentCode: h.apartmentCode,
        headName: h.headOfHouseholdName,
        remain: h.overdueRemain,
        periodCount: h.overduePeriodCount,
        oldestPeriodLabel:
          h.oldestOverdueMonthIndex !== null ? `${BILLING_MONTHS[h.oldestOverdueMonthIndex]}/2026` : '11/2026',
      }))

    return {
      loading: false,
      error: null,
      todayLabel: 'Thứ Hai 16/11/2026',
      period: { key: '2026-11', label: '11/2026', dueDateLabel: '15/11/2026', daysPastDue: 1 },
      current: {
        due: dueCurrentPeriod,
        collected: paidCurrentPeriod,
        householdsTotal: households.length,
        paidFull: countPaidFull,
        partial: countPartial,
        unpaid: countUnpaid,
      },
      previous: {
        label: '10/2026',
        // Dữ liệu mẫu lưu tỷ lệ theo % (0–100); mô hình dùng 0–1
        collectionRate: priorCollectionRates[4] !== undefined ? priorCollectionRates[4] / 100 : null,
        // Số căn nộp đủ kỳ 10 vào cuối kỳ
        paidFull: octoberFullCounts[octoberFullCounts.length - 1] ?? null,
      },
      today: { collected: currentDailyCollected[DEMO_DAY_INDEX] ?? 0, receiptCount: receiptsTodayCount },
      periods,
      remindRows,
      overdue: {
        sum: overdueSum,
        rows: overdueRows,
        threePlusSum: overdue3PlusSum,
        threePlusCount: overdue3PlusHouseholds.length,
      },
      calendar: { monthLabel: 'Tháng 11/2026', days: DEMO_WEEK },
      nextPeriod: { label: '12/2026', generateOnLabel: '01/12' },
      reminded: remindedApartments,
      remind: async (row) => remindApartment(row.apartmentCode),
    }
  }, [
    households,
    totalAreaM2,
    dueCurrentPeriod,
    paidCurrentPeriod,
    countPaidFull,
    countPartial,
    countUnpaid,
    overdueHouseholds,
    overdueSum,
    overdue3PlusHouseholds,
    overdue3PlusSum,
    receiptsTodayCount,
    priorCollectionRates,
    octoberFullCounts,
    currentDailyCollected,
    remindedApartments,
    remindApartment,
  ])
}
