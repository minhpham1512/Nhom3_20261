import { createContext, useContext } from 'react'
import type {
  PeriodStatusCode,
  PaymentMethod,
  SeedAccount,
  SeedAuditEntry,
  SeedFeeItem,
  SeedHousehold,
  SeedReceipt,
  SeedReceiptItem,
} from './seed'
import type { CalculationMethod, UserRole, VehicleType } from '@shared'
import type { HouseholdTotals, SectionState } from './liveData'

export interface ComputedDueItem {
  id: string
  monthIndex: number
  feeName: string
  monthLabel: string
  dueAmount: number
  paidAmount: number
  remainAmount: number
  statusCode: PeriodStatusCode
}

export interface ComputedHousehold extends SeedHousehold {
  outstandingItems: ComputedDueItem[]
  currentPeriodRemain: number
  overdueRemain: number
  totalDebt: number
  k11ComputedStatus: PeriodStatusCode
  overduePeriodCount: number
  oldestOverdueMonthIndex: number | null
}

export interface ComputedReceipt extends SeedReceipt {
  cancelled: boolean
  cancellationReason?: string
  totalAmount: number
  items: SeedReceiptItem[]
}

export interface ComputedFeeRow extends SeedFeeItem {
  nextPrice?: number
  /** Kỳ bắt đầu áp dụng giá mới, dạng MM/yyyy */
  nextPriceFrom?: string
  expectedPerPeriod: number | null
  /** Chữ hiển thị trong nhãn trạng thái, ví dụ "Đang áp dụng" hoặc "Áp dụng từ 01/2027". */
  displayStatus: string
  statusTone: 'success' | 'neutral' | 'info'
}

export interface ComputedCampaignRow {
  index: number
  id: number
  name: string
  fromDate: string
  toDate: string
  /** null khi chưa có dữ liệu (chế độ demo chưa tính hoặc không tải được đóng góp) */
  participatingCount: number | null
  totalCollected: number | null
  open: boolean
  /** Chỉ có khi đăng nhập thật: trạng thái theo ngày của backend */
  status?: 'UPCOMING' | 'OPEN' | 'CLOSED'
}

export interface ComputedAccountRow extends SeedAccount {
  effectiveStatus: 'A' | 'I' | 'L'
  enabled: boolean
  statusLabel: string
}

export type DrawerState =
  | { type: 'collect'; apartmentCode: string }
  | { type: 'receipt'; receiptNumber: string; justMade?: boolean }
  | { type: 'fee'; feeKey: string | null; feeName: string; feePrice: number | null }
  | { type: 'donate'; campaignIndex: number }
  | { type: 'campaign' }
  | { type: 'account' }
  /** Mật khẩu tạm vừa cấp: hiện trong ngăn để người quản trị chép lại, không tự biến mất. */
  | { type: 'tempPassword'; username: string; password: string }
  | null

export interface BlueMoonContextValue {
  households: ComputedHousehold[]
  byApartment: Record<string, ComputedHousehold>
  receipts: ComputedReceipt[]
  validReceipts: ComputedReceipt[]
  fees: ComputedFeeRow[]
  campaigns: ComputedCampaignRow[]
  accounts: ComputedAccountRow[]
  auditLogs: SeedAuditEntry[]
  /** true = khoản thu, đợt đóng góp, tài khoản, nhật ký lấy từ backend; false = dữ liệu mẫu (demo) */
  liveMode: boolean
  liveStatus: Record<'fees' | 'campaigns' | 'accounts' | 'auditLogs', SectionState>
  totalAreaM2: number
  /** Chỉ có khi đăng nhập thật: số hộ đang ở và tổng diện tích lấy từ backend. */
  householdTotals: HouseholdTotals | null
  dueCurrentPeriod: number
  paidCurrentPeriod: number
  countPaidFull: number
  countPartial: number
  countUnpaid: number
  overdueHouseholds: ComputedHousehold[]
  overdueSum: number
  totalDebtAll: number
  overdue3PlusHouseholds: ComputedHousehold[]
  overdue3PlusSum: number
  receiptsTodayCount: number
  priorCollectionRates: number[]
  octoberCumulative: number[]
  octoberDaily: number[]
  octoberFullCounts: number[]
  octoberUnpaidCounts: number[]
  currentDailyCollected: number[]
  currentCumulativeCollected: number[]
  currentFullCounts: number[]
  currentUnpaidCounts: number[]
  historySnapshots: { sum: number; count: number; sum3Plus: number }[]
  fee6PeriodTotals: {
    key: string
    name: string
    dueTotal: number
    collectedTotal: number
    remainingTotal: number
    ratePercent: number
  }[]
  remindedApartments: Record<string, boolean>
  drawer: DrawerState
  toast: string | null
  flash: (message: string) => void
  openCollectDrawer: (apartmentCode: string) => void
  openReceiptDrawer: (receiptNumber: string, justMade?: boolean) => void
  openFeeDrawer: (feeKey: string | null, feeName: string, feePrice: number | null) => void
  openDonateDrawer: (campaignIndex: number) => void
  openCampaignDrawer: () => void
  /** Tải lại đợt đóng góp và số liệu đóng góp (đăng nhập thật) */
  reloadCampaigns: () => Promise<void>
  openAccountDrawer: () => void
  closeDrawer: () => void
  collectReceipt: (params: {
    apartmentCode: string
    itemIds: string[]
    payerName: string
    method: PaymentMethod
  }) => void
  cancelReceipt: (receiptNumber: string, reason: string) => void
  remindApartment: (apartmentCode: string) => void
  /**
   * 'saved': đã lưu và đóng ngăn. 'confirm': backend cần xác nhận vì giá ngoài khung,
   * gọi lại với confirmPriceWarning = true. 'error': đã báo lỗi, giữ ngăn mở.
   */
  saveFee: (params: {
    key: string | null
    name: string
    unitPrice: number
    confirmPriceWarning?: boolean
    /** Chỉ dùng khi tạo mới. */
    calculationMethod?: CalculationMethod
    vehicleType?: VehicleType
    /** Kỳ bắt đầu thu (YYYY-MM), chỉ dùng khi tạo mới; mặc định là kỳ hiện tại. */
    startMonth?: string
  }) => Promise<'saved' | 'confirm' | 'error'>
  recordDonation: (params: { campaignIndex: number; apartmentCode: string; amount: number }) => void
  createCampaign: (params: { name: string; endDate: string }) => Promise<void>
  toggleAccount: (username: string) => Promise<void>
  resetAccountPassword: (username: string) => Promise<void>
  /** Tạo tài khoản; true nếu đã tạo (ngăn đã đóng), false nếu lỗi (đã báo, giữ ngăn mở). */
  createAccount: (params: {
    fullName: string
    username: string
    role: UserRole
    password: string
    /** Hộ và nhân khẩu thật trong hộ, bắt buộc với vai trò CU_DAN. */
    householdId?: number
    memberId?: number
  }) => Promise<boolean>
  /** true nếu đã đổi, false nếu lỗi (đã báo). */
  changeAccountRole: (params: {
    id: number
    username: string
    role: UserRole
    householdId?: number
    memberId?: number
  }) => Promise<boolean>
  isAccountEnabled: (username: string) => boolean
}

export const BlueMoonContext = createContext<BlueMoonContextValue | undefined>(undefined)

export function useBlueMoon(): BlueMoonContextValue {
  const context = useContext(BlueMoonContext)
  if (!context) {
    throw new Error('useBlueMoon must be used within a BlueMoonProvider')
  }
  return context
}
