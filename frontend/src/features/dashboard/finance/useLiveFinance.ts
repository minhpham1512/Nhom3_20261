import { useCallback, useMemo, useState } from 'react'
import type { DebtListResponse, Due, Receipt, StatisticsResponse } from '@shared'
import { api } from '../../../lib/client'
import { apiErrorMessage } from '../../../lib/errors'
import { useBlueMoon } from '../../bluemoon/useBlueMoon'
import { useLoadable } from '../../households/householdsApi'
import { billingApi } from '../../receipts/receiptsApi'
import { reportsApi } from '../../reports/reportsApi'
import type { CalendarDay, FinanceModel, FinancePeriodPoint, OverdueRow, RemindRow } from './financeModel'

const PERIOD_COUNT = 6
const PAGE_SIZE = 100
const WEEKDAY_LONG = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']
const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

/* ---------- Ngày tháng (theo giờ máy) ---------- */

const pad2 = (n: number) => String(n).padStart(2, '0')
/** Date → YYYY-MM-DD */
const isoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
/** Date → YYYY-MM */
const monthKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
/** 2026-11 → 11/2026 */
const monthLabel = (key: string) => `${key.slice(5)}/${key.slice(0, 4)}`
/** 2026-11-15 → 15/11/2026 */
const dateLabel = (iso: string) => iso.split('-').reverse().join('/')
/** Lùi/tiến `delta` tháng, trả về ngày 01 của tháng đó. */
const addMonths = (d: Date, delta: number) => new Date(d.getFullYear(), d.getMonth() + delta, 1)

/* ---------- Tải dữ liệu ---------- */

/** Đọc hết các trang của một API danh sách. */
async function fetchAll<T>(load: (page: number) => Promise<{ total: number; items: T[] }>): Promise<T[]> {
  const all: T[] = []
  for (let page = 1; ; page += 1) {
    const data = await load(page)
    all.push(...data.items)
    if (all.length >= data.total || data.items.length === 0) return all
  }
}

type DebtHousehold = DebtListResponse['items'][number]

interface RawFinance {
  stats: StatisticsResponse
  currentDues: Due[]
  previousDues: Due[]
  currentDebts: DebtHousehold[]
  pastDebts: DebtHousehold[]
  monthReceipts: Receipt[]
}

async function fetchFinance(curKey: string, prevKey: string, fromDate: string, toDate: string): Promise<RawFinance> {
  const [stats, currentDues, previousDues, currentDebts, pastDebts, monthReceipts] = await Promise.all([
    reportsApi.getStats({ periodType: 'MONTH', from: fromDate, to: toDate }),
    fetchAll((page) => billingApi.listDues({ month: curKey, page, pageSize: PAGE_SIZE })),
    fetchAll((page) => billingApi.listDues({ month: prevKey, page, pageSize: PAGE_SIZE })),
    fetchAll((page) => billingApi.listDebts({ month: curKey, page, pageSize: PAGE_SIZE })),
    fetchAll((page) => billingApi.listDebts({ toMonth: prevKey, page, pageSize: PAGE_SIZE })),
    fetchAll((page) => billingApi.listReceipts({ month: curKey, status: 'HOP_LE', page, pageSize: PAGE_SIZE })),
  ])
  return { stats, currentDues, previousDues, currentDebts, pastDebts, monthReceipts }
}

/** Đếm số hộ nộp đủ / nộp thiếu / chưa nộp trong một kỳ từ danh sách khoản phải nộp. */
function countHouseholds(dues: Due[]) {
  const byHousehold = new Map<number, { due: number; paid: number }>()
  for (const d of dues) {
    const h = byHousehold.get(d.householdId) ?? { due: 0, paid: 0 }
    h.due += d.amountDue
    h.paid += d.amountPaid
    byHousehold.set(d.householdId, h)
  }
  let paidFull = 0
  let partial = 0
  let unpaid = 0
  for (const h of byHousehold.values()) {
    if (h.paid >= h.due) paidFull += 1
    else if (h.paid > 0) partial += 1
    else unpaid += 1
  }
  return { total: byHousehold.size, paidFull, partial, unpaid }
}

/* ---------- Hook ---------- */

/**
 * Tổng quan tài chính từ API thật. `enabled = false` thì không gọi API (chế độ demo).
 * Kỳ hiện tại = tháng hiện tại theo giờ máy.
 */
export function useLiveFinance(enabled: boolean): FinanceModel {
  const { flash } = useBlueMoon()
  const [reminded, setReminded] = useState<Record<string, boolean>>({})

  // Mốc thời gian tính một lần khi mở trang
  const [now] = useState(() => new Date())
  const curKey = monthKey(now)
  const prevKey = monthKey(addMonths(now, -1))
  const fromDate = `${monthKey(addMonths(now, -(PERIOD_COUNT - 1)))}-01`
  const toDate = isoDate(now)

  const loaded = useLoadable(enabled ? `finance-${curKey}` : null, () =>
    fetchFinance(curKey, prevKey, fromDate, toDate),
  )

  const remind = useCallback(
    async (row: RemindRow) => {
      if (row.householdId === null) return
      try {
        await api.post('/dues/notifications', { month: curKey, householdIds: [row.householdId] })
        setReminded((prev) => ({ ...prev, [row.apartmentCode]: true }))
        flash(`Đã tạo thông báo nhắc nộp kỳ ${monthLabel(curKey)} cho căn ${row.apartmentCode}`)
      } catch (err) {
        flash(apiErrorMessage(err, 'Không gửi được nhắc nộp.'))
      }
    },
    [curKey, flash],
  )

  const raw = loaded.data

  return useMemo<FinanceModel>(() => {
    const todayIso = isoDate(now)

    // 6 kỳ: lấy từ /api/stats (đã có sẵn mọi kỳ, kể cả kỳ chưa lập phí = 0)
    const periods: FinancePeriodPoint[] = (raw?.stats.byPeriod ?? []).map((p) => {
      const key = p.period ?? ''
      return {
        key,
        label: `${key.slice(5)}/${key.slice(2, 4)}`,
        due: p.amountDue ?? 0,
        collected: p.amountCollected ?? 0,
        isCurrent: key === curKey,
      }
    })
    const prevPoint = periods.find((p) => p.key === prevKey)

    // Kỳ hiện tại
    const currentDues = raw?.currentDues ?? []
    const cur = countHouseholds(currentDues)
    const curDue = currentDues.reduce((s, d) => s + d.amountDue, 0)
    const curPaid = currentDues.reduce((s, d) => s + d.amountPaid, 0)
    const dueDates = currentDues.flatMap((d) => (d.dueDate ? [d.dueDate] : [])).sort()
    const firstDueDate = dueDates[0] ?? null
    const daysPastDue =
      firstDueDate === null
        ? null
        : Math.round((Date.parse(`${todayIso}T00:00:00`) - Date.parse(`${firstDueDate}T00:00:00`)) / 86_400_000)

    // Kỳ trước
    const prevCount = raw && raw.previousDues.length > 0 ? countHouseholds(raw.previousDues) : null

    // Thu hôm nay
    const todayReceipts = (raw?.monthReceipts ?? []).filter((r) => isoDate(new Date(r.paidAt)) === todayIso)

    // Cần nhắc nộp kỳ này
    const partialIds = new Set(
      [...new Set(currentDues.map((d) => d.householdId))].filter((id) =>
        currentDues.some((d) => d.householdId === id && d.amountPaid > 0),
      ),
    )
    const remindRows: RemindRow[] = (raw?.currentDebts ?? [])
      .map((h) => ({
        householdId: h.householdId ?? null,
        apartmentCode: h.apartmentCode ?? '—',
        headName: h.headOfHouseholdName ?? '',
        remain: h.totalRemaining ?? 0,
        partial: h.householdId !== undefined && partialIds.has(h.householdId),
      }))
      .sort((a, b) => b.remain - a.remain)

    // Nợ các kỳ đã qua
    const overdueRows: OverdueRow[] = (raw?.pastDebts ?? [])
      .map((h) => {
        const months = [...new Set((h.items ?? []).map((i) => i.month ?? ''))].filter(Boolean).sort()
        return {
          householdId: h.householdId ?? null,
          apartmentCode: h.apartmentCode ?? '—',
          headName: h.headOfHouseholdName ?? '',
          remain: h.totalRemaining ?? 0,
          periodCount: months.length,
          oldestPeriodLabel: months[0] ? monthLabel(months[0]) : '—',
        }
      })
      .sort((a, b) => b.periodCount - a.periodCount || b.remain - a.remain)
    const threePlus = overdueRows.filter((r) => r.periodCount >= 3)

    // Lịch tuần: hôm nay ở giữa
    const dueDateSet = new Set(dueDates)
    const days: CalendarDay[] = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i - 3)
      const key = isoDate(d)
      const isToday = key === todayIso
      const isDue = dueDateSet.has(key)
      return {
        key,
        day: d.getDate(),
        dow: WEEKDAY_SHORT[d.getDay()],
        isToday,
        dot: isDue ? ('due' as const) : null,
        title: isDue ? `${dateLabel(key)}: hạn nộp kỳ ${monthLabel(curKey)}` : isToday ? 'Hôm nay' : '',
      }
    })

    const next = addMonths(now, 1)

    return {
      loading: enabled && !raw && loaded.loading,
      error: loaded.error,
      todayLabel: `${WEEKDAY_LONG[now.getDay()]} ${dateLabel(todayIso)}`,
      period: {
        key: curKey,
        label: monthLabel(curKey),
        dueDateLabel: firstDueDate ? dateLabel(firstDueDate) : null,
        daysPastDue,
      },
      current: {
        due: curDue,
        collected: curPaid,
        householdsTotal: cur.total,
        paidFull: cur.paidFull,
        partial: cur.partial,
        unpaid: cur.unpaid,
      },
      previous: {
        label: monthLabel(prevKey),
        collectionRate: prevPoint && prevPoint.due > 0 ? prevPoint.collected / prevPoint.due : null,
        paidFull: prevCount ? prevCount.paidFull : null,
      },
      today: {
        collected: todayReceipts.reduce((s, r) => s + r.totalAmount, 0),
        receiptCount: todayReceipts.length,
      },
      periods,
      remindRows,
      overdue: {
        sum: overdueRows.reduce((s, r) => s + r.remain, 0),
        rows: overdueRows,
        threePlusSum: threePlus.reduce((s, r) => s + r.remain, 0),
        threePlusCount: threePlus.length,
      },
      calendar: { monthLabel: `Tháng ${pad2(now.getMonth() + 1)}/${now.getFullYear()}`, days },
      nextPeriod: { label: monthLabel(monthKey(next)), generateOnLabel: `01/${pad2(next.getMonth() + 1)}` },
      reminded,
      remind,
    }
  }, [raw, now, curKey, prevKey, enabled, loaded.loading, loaded.error, reminded, remind])
}
