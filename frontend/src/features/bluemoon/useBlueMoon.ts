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
  expectedPerPeriod: number | null
  displayStatus: 'Đang áp dụng' | 'Ngừng áp dụng' | 'Từ kỳ 12'
  statusTone: 'success' | 'neutral' | 'info'
}

export interface ComputedCampaignRow {
  index: number
  id: number
  name: string
  fromDate: string
  toDate: string
  participatingCount: number
  totalCollected: number
  open: boolean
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
  totalAreaM2: number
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
  closeDrawer: () => void
  collectReceipt: (params: {
    apartmentCode: string
    itemIds: string[]
    payerName: string
    method: PaymentMethod
  }) => void
  cancelReceipt: (receiptNumber: string, reason: string) => void
  remindApartment: (apartmentCode: string) => void
  saveFee: (params: { key: string | null; name: string; unitPrice: number }) => Promise<void>
  recordDonation: (params: { campaignIndex: number; apartmentCode: string; amount: number }) => void
  createCampaign: (params: { name: string; endDate: string }) => Promise<void>
  toggleAccount: (username: string) => void
  resetAccountPassword: (username: string) => void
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
