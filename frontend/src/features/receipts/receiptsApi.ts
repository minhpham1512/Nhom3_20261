import type {
  DebtListResponse,
  Due,
  DueListResponse,
  DueStatus,
  GenerateDuesResponse,
  Receipt,
  ReceiptCreateRequest,
  ReceiptListResponse,
  ReceiptStatus,
} from '@shared'
import { api } from '../../lib/client'
import { useLoadable } from '../households/householdsApi'

/* ---------- Nhãn hiển thị ---------- */

export const DUE_STATUS_META: Record<DueStatus, { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  CHUA_NOP: { label: 'Chưa nộp', tone: 'danger' },
  NOP_THIEU: { label: 'Nộp thiếu', tone: 'warning' },
  DA_NOP: { label: 'Đã nộp', tone: 'success' },
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Kỳ hiện tại theo giờ máy, dạng YYYY-MM. */
export function currentMonth(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}

/** YYYY-MM → MM/YYYY */
export const monthLabel = (month: string) => `${month.slice(5)}/${month.slice(0, 4)}`

/** Kỳ liền trước một kỳ YYYY-MM. */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`
}

/** Thời điểm ISO → dd/mm/yyyy HH:mm theo giờ máy. */
export function dateTimeDisplay(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/* ---------- Gọi API (xem doc/swagger.yaml, US17, US18, US20, US22) ---------- */

export const billingApi = {
  listDues: (params: {
    month?: string
    householdId?: number
    status?: DueStatus
    outstandingOnly?: boolean
    page?: number
    pageSize?: number
  }) => api.get<DueListResponse>('/dues', { params }).then((r) => r.data),
  generateDues: (body: { month: string; dueDate?: string }) =>
    api.post<GenerateDuesResponse>('/dues', body).then((r) => r.data),
  listReceipts: (params: {
    month?: string
    householdId?: number
    status?: ReceiptStatus
    page?: number
    pageSize?: number
  }) => api.get<ReceiptListResponse>('/receipts', { params }).then((r) => r.data),
  getReceipt: (id: number) => api.get<Receipt>(`/receipts/${id}`).then((r) => r.data),
  createReceipt: (body: ReceiptCreateRequest) => api.post<Receipt>('/receipts', body).then((r) => r.data),
  cancelReceipt: (id: number, reason: string) =>
    api.post<Receipt>(`/receipts/${id}/cancel`, { reason }).then((r) => r.data),
  /** US21: công nợ nhóm theo hộ. Dùng month hoặc fromMonth/toMonth, không dùng cùng lúc. */
  listDebts: (params: {
    month?: string
    fromMonth?: string
    toMonth?: string
    householdId?: number
    page?: number
    pageSize?: number
  }) => api.get<DebtListResponse>('/debts', { params }).then((r) => r.data),
  /** US24: lịch sử phiếu thu của một hộ, cũ trước; gồm cả phiếu đã hủy. */
  listHouseholdReceipts: (householdId: number, params: { year?: number; feeId?: number; page?: number; pageSize?: number }) =>
    api.get<ReceiptListResponse>(`/households/${householdId}/receipts`, { params }).then((r) => r.data),
  /** Đường dẫn trang in (HTML); mở ở tab mới, cookie phiên đi kèm vì cùng origin qua proxy. */
  printUrl: (id: number) => `/api/receipts/${id}/print`,
}

/** Đọc hết các trang của một API danh sách (tối đa 100 dòng mỗi trang). */
async function fetchAll<T>(load: (page: number) => Promise<{ total: number; items: T[] }>): Promise<T[]> {
  const all: T[] = []
  for (let page = 1; ; page += 1) {
    const data = await load(page)
    all.push(...data.items)
    if (all.length >= data.total || data.items.length === 0) return all
  }
}

/** Số liệu tổng của kỳ cho các thẻ KPI: đã thu (phiếu hợp lệ) và còn phải thu. */
export async function fetchMonthSummary(month: string) {
  const [valid, outstanding, cancelled] = await Promise.all([
    fetchAll((page) => billingApi.listReceipts({ month, status: 'HOP_LE', page, pageSize: 100 })),
    fetchAll((page) => billingApi.listDues({ month, outstandingOnly: true, page, pageSize: 100 })),
    billingApi.listReceipts({ month, status: 'DA_HUY', pageSize: 1 }),
  ])
  return {
    validCount: valid.length,
    collected: valid.reduce((s, r) => s + r.totalAmount, 0),
    cancelledCount: cancelled.total,
    outstandingAmount: outstanding.reduce((s, d) => s + d.amountRemaining, 0),
    outstandingHouseholds: new Set(outstanding.map((d) => d.householdId)).size,
  }
}

/** Mọi khoản còn nợ của một hộ (qua các kỳ), kỳ cũ trước. */
export const fetchOutstandingDues = (householdId: number): Promise<Due[]> =>
  fetchAll((page) => billingApi.listDues({ householdId, outstandingOnly: true, page, pageSize: 100 }))

/* ---------- Hook ---------- */

export function useReceiptList(params: { month: string; status: ReceiptStatus | 'ALL'; page: number; version: number }) {
  return useLoadable(JSON.stringify(params), () =>
    billingApi.listReceipts({
      month: params.month || undefined,
      status: params.status === 'ALL' ? undefined : params.status,
      page: params.page,
      pageSize: 20,
    }),
  )
}

/** Bộ lọc kỳ của trang Công nợ: mọi kỳ, một kỳ, hoặc một khoảng kỳ. */
export type DebtPeriod =
  | { mode: 'all' }
  | { mode: 'month'; month: string }
  | { mode: 'range'; fromMonth: string; toMonth: string }

export function useDebtList(params: { period: DebtPeriod; page: number; pageSize: number; version: number }) {
  const { period } = params
  return useLoadable(JSON.stringify(params), () =>
    billingApi.listDebts({
      ...(period.mode === 'month' ? { month: period.month || undefined } : {}),
      ...(period.mode === 'range'
        ? { fromMonth: period.fromMonth || undefined, toMonth: period.toMonth || undefined }
        : {}),
      page: params.page,
      pageSize: params.pageSize,
    }),
  )
}

export function useHouseholdReceiptHistory(
  householdId: number | null,
  params: { year: number | null; page: number; pageSize: number; version: number },
) {
  return useLoadable(householdId === null ? null : JSON.stringify({ householdId, ...params }), () =>
    billingApi.listHouseholdReceipts(householdId!, {
      year: params.year ?? undefined,
      page: params.page,
      pageSize: params.pageSize,
    }),
  )
}

export function useMonthSummary(month: string, version: number) {
  return useLoadable(month ? `${month}-${version}` : null, () => fetchMonthSummary(month))
}

export function useReceipt(id: number | null, version: number) {
  return useLoadable(id === null ? null : `${id}-${version}`, () => billingApi.getReceipt(id!))
}

export function useOutstandingDues(householdId: number | null) {
  return useLoadable(householdId === null ? null : String(householdId), () => fetchOutstandingDues(householdId!))
}
