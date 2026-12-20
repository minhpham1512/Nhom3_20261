import { useCallback, useEffect, useState } from 'react'
import type {
  AuditAction,
  AuditLog,
  AuditLogListResponse,
  CampaignListResponse,
  ContributionCampaign,
  ContributionListResponse,
  Fee,
  FeeListResponse,
  FeePrice,
  User,
  UserListResponse,
  UserRole,
} from '@shared'
import { api } from '../../lib/client'
import { apiErrorMessage } from '../../lib/errors'
import { fetchActiveHouseholdTotals } from '../households/householdsApi'
import { VEHICLE_LABEL } from '../vehicles/vehiclesApi'
import type { SeedAuditEntry } from './seed'
import type { ComputedAccountRow, ComputedCampaignRow, ComputedFeeRow } from './useBlueMoon'

/* ---------- Ngày tháng (theo giờ máy, không theo ngày giả 16/11/2026 của dữ liệu mẫu) ---------- */

const pad = (n: number) => String(n).padStart(2, '0')

/** Hôm nay dạng YYYY-MM-DD. */
export function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Ngày 1 của tháng sau dạng YYYY-MM-DD: đổi đơn giá chỉ áp dụng từ kỳ sau. */
export function firstDayOfNextMonthIso(): string {
  const d = new Date()
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-01`
}

/** YYYY-MM-DD → dd/mm/yyyy */
export function isoToDisplay(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

/** dd/mm/yyyy → YYYY-MM-DD */
export function displayToIso(value: string): string {
  const [d, m, y] = value.trim().split('/')
  return `${y}-${m}-${d}`
}

/** YYYY-MM-DD → MM/yyyy (tên kỳ thu) */
export function isoToPeriod(iso: string): string {
  const [y, m] = iso.slice(0, 10).split('-')
  return `${m}/${y}`
}

/** Dòng đầu trang theo ngày thật: kỳ là tháng hiện tại, hạn nộp ngày 15 của tháng đó. */
export function currentPeriodHeader(showDeadline = true): string {
  const d = new Date()
  const mm = pad(d.getMonth() + 1)
  return `Kỳ ${mm}/${d.getFullYear()}${showDeadline ? ` · hạn nộp 15/${mm}` : ''} · hôm nay ${pad(d.getDate())}/${mm}`
}

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export { apiErrorMessage } from '../../lib/errors'

/* ---------- Chuyển dữ liệu backend về dạng các trang đang dùng ---------- */

function feeDescription(fee: Fee): string {
  if (fee.calculationMethod === 'THEO_SO_XE') {
    return fee.vehicleType ? `Phí gửi xe · ${VEHICLE_LABEL[fee.vehicleType]}` : 'Phí gửi xe'
  }
  if (fee.calculationMethod === 'NHAP_TAY') return 'Thu hộ, nhập tay từng hộ'
  return fee.category === 'SERVICE_FEE' ? 'Phí dịch vụ' : 'Khoản thu khác'
}

function toFeeRow(fee: Fee, prices: FeePrice[], totalAreaM2: number | null): ComputedFeeRow {
  const today = todayIso()
  // Mốc giá sớm nhất có hiệu lực sau hôm nay = giá mới của kỳ sau.
  const upcoming = prices
    .filter((p) => p.effectiveFrom > today)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0]
  const active = fee.status === 'HOAT_DONG'
  // Khoản mới tạo: mốc giá đầu tiên nằm ở kỳ sau, nên kỳ này chưa thu.
  const notStarted = fee.effectiveFrom > today
  const perArea = (fee.calculationMethod ?? 'THEO_DIEN_TICH') === 'THEO_DIEN_TICH'
  return {
    ...fee,
    key: String(fee.id),
    description: feeDescription(fee),
    // Chỉ hiện dòng "Từ kỳ ..." khi đó là giá mới thay cho giá đang áp dụng.
    nextPrice: notStarted ? undefined : upcoming?.unitPrice,
    nextPriceFrom: !notStarted && upcoming ? isoToPeriod(upcoming.effectiveFrom) : undefined,
    // Chỉ dự kiến được khoản theo diện tích: đơn giá hiện hành × tổng diện tích các hộ đang ở.
    expectedPerPeriod: perArea && active && !notStarted && totalAreaM2 !== null ? Math.round(fee.unitPrice * totalAreaM2) : null,
    displayStatus: !active ? 'Ngừng áp dụng' : notStarted ? `Áp dụng từ ${isoToPeriod(fee.effectiveFrom)}` : 'Đang áp dụng',
    statusTone: !active ? 'neutral' : notStarted ? 'info' : 'success',
  }
}

interface CampaignStats {
  households: Set<number>
  total: number
}

function toCampaignRow(c: ContributionCampaign, index: number, stats: Map<number, CampaignStats> | null): ComputedCampaignRow {
  const s = stats?.get(c.id)
  return {
    index,
    id: c.id,
    name: c.name,
    fromDate: isoToDisplay(c.startDate),
    toDate: isoToDisplay(c.endDate),
    // Số căn tham gia và tổng tiền tính từ các khoản đóng góp hợp lệ; null nếu không tải được.
    participatingCount: stats ? (s?.households.size ?? 0) : null,
    totalCollected: stats ? (s?.total ?? 0) : null,
    open: c.status === 'OPEN',
    status: c.status,
  }
}

/** Gom các khoản đóng góp hợp lệ theo đợt: số hộ tham gia và tổng tiền. */
async function fetchCampaignStats(): Promise<Map<number, CampaignStats>> {
  const stats = new Map<number, CampaignStats>()
  for (let page = 1, seen = 0; ; page += 1) {
    const { data } = await api.get<ContributionListResponse>('/contributions', {
      params: { status: 'HOP_LE', page, pageSize: 100 },
    })
    for (const item of data.items) {
      const s = stats.get(item.campaignId) ?? { households: new Set<number>(), total: 0 }
      s.households.add(item.householdId)
      s.total += item.amount
      stats.set(item.campaignId, s)
    }
    seen += data.items.length
    if (seen >= data.total || data.items.length === 0) return stats
  }
}

function toAccountRow(u: User): ComputedAccountRow {
  const lockedUntil = u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now() ? u.lockedUntil : null
  const enabled = u.status === 'ACTIVE'
  const effectiveStatus: 'A' | 'I' | 'L' = !enabled ? 'I' : lockedUntil ? 'L' : 'A'
  const until = lockedUntil ? new Date(lockedUntil) : null
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    statusCode: effectiveStatus,
    status: u.status,
    lockedUntil: u.lockedUntil ?? null,
    // Backend chưa lưu thời điểm đăng nhập gần nhất.
    lastLogin: '—',
    mustChangePassword: u.mustChangePassword,
    apartmentCode: u.apartmentCode,
    enabled,
    effectiveStatus,
    statusLabel:
      effectiveStatus === 'A'
        ? 'Hoạt động'
        : effectiveStatus === 'I'
          ? 'Đã tắt'
          : `Tạm khóa đến ${pad(until!.getHours())}:${pad(until!.getMinutes())}`,
  }
}

const ACTION_LABELS: Record<AuditAction, string> = {
  CREATE: 'Tạo',
  UPDATE: 'Cập nhật',
  DELETE: 'Xóa',
  CANCEL: 'Hủy',
  STATUS_CHANGE: 'Đổi trạng thái',
  RESET_PASSWORD: 'Cấp mật khẩu tạm',
}

function toAuditEntry(l: AuditLog): SeedAuditEntry {
  return {
    id: l.id,
    time: formatDateTime(l.createdAt),
    username: l.username || 'Hệ thống',
    description: `${ACTION_LABELS[l.action] ?? l.action} ${l.entityType}${l.entityId ? ` #${l.entityId}` : ''}`,
  }
}

/* ---------- Hook tải dữ liệu ---------- */

export interface HouseholdTotals {
  count: number
  areaM2: number
}

export interface SectionState {
  loading: boolean
  error: string | null
  /** Vai trò hiện tại không được backend cho xem phần này. */
  forbidden: boolean
}

export interface LiveData {
  fees: ComputedFeeRow[]
  campaigns: ComputedCampaignRow[]
  accounts: ComputedAccountRow[]
  auditLogs: SeedAuditEntry[]
  /** Số hộ đang ở và tổng diện tích (tải cùng khoản thu); null khi chưa có hoặc không tải được. */
  householdTotals: HouseholdTotals | null
  status: Record<'fees' | 'campaigns' | 'accounts' | 'auditLogs', SectionState>
  reloadFees: () => Promise<void>
  reloadCampaigns: () => Promise<void>
  reloadAccounts: () => Promise<void>
}

// Quyền đọc theo backend (xem *.routes.ts).
const CAN_READ: Record<'fees' | 'campaigns' | 'accounts' | 'auditLogs', UserRole[]> = {
  fees: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
  campaigns: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
  accounts: ['ADMIN'],
  auditLogs: ['TRUONG_BQT'],
}

const LOADING: SectionState = { loading: true, error: null, forbidden: false }
const FORBIDDEN: SectionState = { loading: false, error: null, forbidden: true }

/**
 * Tải khoản thu, đợt đóng góp, tài khoản và nhật ký từ backend.
 * `role` = null nghĩa là không dùng dữ liệu thật (chưa đăng nhập hoặc đang ở chế độ demo).
 */
export function useLiveData(role: UserRole | null): LiveData {
  const allowed = (k: keyof typeof CAN_READ) => role !== null && CAN_READ[k].includes(role)

  const [fees, setFees] = useState<ComputedFeeRow[]>([])
  const [campaigns, setCampaigns] = useState<ComputedCampaignRow[]>([])
  const [accounts, setAccounts] = useState<ComputedAccountRow[]>([])
  const [auditLogs, setAuditLogs] = useState<SeedAuditEntry[]>([])
  const [householdTotals, setHouseholdTotals] = useState<HouseholdTotals | null>(null)
  const [status, setStatus] = useState<LiveData['status']>({
    fees: LOADING,
    campaigns: LOADING,
    accounts: LOADING,
    auditLogs: LOADING,
  })

  const setSection = (k: keyof LiveData['status'], s: SectionState) =>
    setStatus((prev) => ({ ...prev, [k]: s }))

  const load = useCallback(
    async <T,>(k: keyof LiveData['status'], fetcher: () => Promise<T>, apply: (data: T) => void) => {
      // Không có quyền thì không gọi API; trạng thái "không có quyền" được tính lúc render.
      if (role === null || !CAN_READ[k].includes(role)) return
      try {
        apply(await fetcher())
        setSection(k, { loading: false, error: null, forbidden: false })
      } catch (err) {
        setSection(k, { loading: false, error: apiErrorMessage(err, 'Không tải được dữ liệu.'), forbidden: false })
      }
    },
    [role],
  )

  const reloadFees = useCallback(
    () =>
      load(
        'fees',
        async () => {
          const { data } = await api.get<FeeListResponse>('/fees', { params: { pageSize: 100 } })
          // Lịch sử đơn giá của từng khoản, để biết giá mới áp dụng từ kỳ sau.
          // Tổng diện tích hộ đang ở; lỗi thì để trống cột "Dự kiến mỗi kỳ" chứ không làm hỏng cả bảng.
          const [prices, totals] = await Promise.all([
            Promise.all(data.items.map((f) => api.get<FeePrice[]>(`/fees/${f.id}/prices`).then((r) => r.data))),
            fetchActiveHouseholdTotals().catch(() => null),
          ])
          return { rows: data.items.map((f, i) => toFeeRow(f, prices[i], totals?.areaM2 ?? null)), totals }
        },
        ({ rows, totals }) => {
          setFees(rows)
          setHouseholdTotals(totals)
        },
      ),
    [load],
  )

  const reloadCampaigns = useCallback(
    () =>
      load(
        'campaigns',
        async () => {
          const [{ data }, stats] = await Promise.all([
            api.get<CampaignListResponse>('/contribution-campaigns', { params: { pageSize: 100 } }),
            // Lỗi khi tải đóng góp thì vẫn hiện danh sách đợt, chỉ để trống cột số liệu.
            fetchCampaignStats().catch(() => null),
          ])
          return data.items.map((c, i) => toCampaignRow(c, i, stats))
        },
        setCampaigns,
      ),
    [load],
  )

  const reloadAccounts = useCallback(
    () =>
      load(
        'accounts',
        async () => {
          const { data } = await api.get<UserListResponse>('/users', { params: { pageSize: 100 } })
          return data.items.map(toAccountRow)
        },
        setAccounts,
      ),
    [load],
  )

  const reloadAuditLogs = useCallback(
    () =>
      load(
        'auditLogs',
        async () => {
          const { data } = await api.get<AuditLogListResponse>('/audit-logs', { params: { pageSize: 50 } })
          return data.items.map(toAuditEntry)
        },
        setAuditLogs,
      ),
    [load],
  )

  // Đồng bộ với backend (hệ thống bên ngoài). load() chỉ gọi setState sau `await`,
  // nên không có setState đồng bộ trong effect; lint không lần ra được điều này.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    void reloadFees()
    void reloadCampaigns()
    void reloadAccounts()
    void reloadAuditLogs()
  }, [reloadFees, reloadCampaigns, reloadAccounts, reloadAuditLogs])

  return {
    fees: allowed('fees') ? fees : [],
    campaigns: allowed('campaigns') ? campaigns : [],
    accounts: allowed('accounts') ? accounts : [],
    auditLogs: allowed('auditLogs') ? auditLogs : [],
    householdTotals: allowed('fees') ? householdTotals : null,
    status: {
      fees: allowed('fees') ? status.fees : FORBIDDEN,
      campaigns: allowed('campaigns') ? status.campaigns : FORBIDDEN,
      accounts: allowed('accounts') ? status.accounts : FORBIDDEN,
      auditLogs: allowed('auditLogs') ? status.auditLogs : FORBIDDEN,
    },
    reloadFees,
    reloadCampaigns,
    reloadAccounts,
  }
}
