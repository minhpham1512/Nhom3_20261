import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { householdsApi } from '../households/householdsApi'
import { api } from '../../lib/client'
import { getApiErrorBody } from '../../lib/errors'
import type { CalculationMethod, UserRole, VehicleType } from '@shared'
import { useAuth } from '../auth/useAuth'
import {
  BILLING_MONTHS,
  OCT_DAILY_WEIGHTS,
  getSeedDataset,
  type PaymentMethod,
  type SeedAuditEntry,
  type SeedReceipt,
} from './seed'
import {
  BlueMoonContext,
  type ComputedAccountRow,
  type ComputedCampaignRow,
  type ComputedDueItem,
  type ComputedFeeRow,
  type ComputedHousehold,
  type ComputedReceipt,
  type DrawerState,
} from './useBlueMoon'
import { apiErrorMessage, displayToIso, firstDayOfNextMonthIso, isoToPeriod, todayIso, useLiveData } from './liveData'

const AUDIT_TIMES = ['09:41', '09:44', '09:52', '10:03', '10:11', '10:20']
const RECEIPT_TIMES = ['09:41', '09:48', '09:55', '10:02', '10:09', '10:16']

/** Id của hộ đang ở căn có đúng mã này (không phân biệt hoa thường). */
async function findActiveHouseholdId(apartmentCode: string): Promise<number | undefined> {
  const code = apartmentCode.trim().toLowerCase()
  const { items } = await householdsApi.list({ apartmentCode: code, status: 'DANG_O', pageSize: 100 })
  return items.find((h) => h.apartmentCode.toLowerCase() === code)?.id
}

export const BlueMoonProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, isDemoSession } = useAuth()
  const dataset = useMemo(() => getSeedDataset(), [])
  // Đăng nhập thật: khoản thu, đợt đóng góp, tài khoản, nhật ký lấy từ backend.
  // Chế độ demo hoặc chưa đăng nhập: dùng dữ liệu mẫu trong seed.ts.
  const liveMode = Boolean(user) && !isDemoSession
  const live = useLiveData(liveMode && user ? user.role : null)

  const [newReceipts, setNewReceipts] = useState<SeedReceipt[]>([])
  const [cancelledReasons, setCancelledReasons] = useState<Record<string, string>>({})
  const [remindedApartments, setRemindedApartments] = useState<Record<string, boolean>>({})
  const [feeEdits, setFeeEdits] = useState<Record<string, number>>({})
  const [newFees, setNewFees] = useState<{ key: string; name: string; unitPrice: number }[]>([])
  const [campaignAdds, setCampaignAdds] = useState<Record<number, { apt: string; amount: number }[]>>({})
  const [newCampaigns, setNewCampaigns] = useState<{ name: string; toDate: string }[]>([])
  const [accountFlips, setAccountFlips] = useState<Record<string, boolean>>({})
  const [sessionAuditLogs, setSessionAuditLogs] = useState<SeedAuditEntry[]>([])
  const [drawer, setDrawer] = useState<DrawerState>(null)
  const [toast, setToast] = useState<string | null>(null)

  const toastTimerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== undefined) {
        window.clearTimeout(toastTimerRef.current)
      }
    }
  }, [])

  const flash = useCallback((message: string) => {
    if (toastTimerRef.current !== undefined) {
      window.clearTimeout(toastTimerRef.current)
    }
    setToast(message)
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null)
    }, 2600)
  }, [])

  const appendLog = useCallback(
    (description: string) => {
      const actor = user?.username || 'ketoan01'
      setSessionAuditLogs((prev) => {
        const t = `16/11 ${AUDIT_TIMES[prev.length % AUDIT_TIMES.length]}`
        return [{ id: 1000 + prev.length, time: t, username: actor, description }, ...prev]
      })
    },
    [user?.username],
  )

  const computed = useMemo(() => {
    const receipts: ComputedReceipt[] = [...newReceipts, ...dataset.receipts.slice().reverse()].map((r) => {
      const cancelled = Boolean(r.baseCancelled) || Boolean(cancelledReasons[r.receiptNumber])
      const totalAmount = r.items.reduce((sum, item) => sum + item.amount, 0)
      return {
        ...r,
        cancelled,
        cancellationReason: cancelledReasons[r.receiptNumber] ?? r.reason,
        totalAmount,
      }
    })

    const validReceipts = receipts.filter((r) => !r.cancelled)
    const paidByDueKey: Record<string, number> = {}
    for (const r of validReceipts) {
      for (const item of r.items) {
        paidByDueKey[item.dueKey] = (paidByDueKey[item.dueKey] || 0) + item.amount
      }
    }

    const households: ComputedHousehold[] = dataset.households.map((h) => {
      const outstandingItems: ComputedDueItem[] = []
      BILLING_MONTHS.forEach((m, mi) => {
        if (mi < 5 && h.priorStatus[mi] === 'D') return
        for (const f of dataset.mandatoryFees) {
          const dueKey = `${h.apartmentCode}|${mi}|${f.key}`
          const dueAmount = h.areaM2 * f.unitPrice
          const paidAmount = paidByDueKey[dueKey] || 0
          const remainAmount = dueAmount - paidAmount
          if (remainAmount > 0) {
            outstandingItems.push({
              id: dueKey,
              monthIndex: mi,
              feeName: f.name,
              monthLabel: `${m}/2026`,
              dueAmount,
              paidAmount,
              remainAmount,
              statusCode: paidAmount > 0 ? 'T' : 'C',
            })
          }
        }
      })

      const currentItems = outstandingItems.filter((x) => x.monthIndex === 5)
      const oldItems = outstandingItems.filter((x) => x.monthIndex < 5)
      const k11ComputedStatus =
        currentItems.length === 0 ? 'D' : currentItems.some((x) => x.paidAmount > 0) ? 'T' : 'C'
      const currentPeriodRemain = currentItems.reduce((sum, x) => sum + x.remainAmount, 0)
      const overdueRemain = oldItems.reduce((sum, x) => sum + x.remainAmount, 0)
      const totalDebt = currentPeriodRemain + overdueRemain
      const overduePeriodCount = new Set(oldItems.map((x) => x.monthIndex)).size
      const oldestOverdueMonthIndex = oldItems.length > 0 ? Math.min(...oldItems.map((x) => x.monthIndex)) : null

      return {
        ...h,
        outstandingItems,
        currentPeriodRemain,
        overdueRemain,
        totalDebt,
        k11ComputedStatus,
        overduePeriodCount,
        oldestOverdueMonthIndex,
      }
    })

    const byApartment: Record<string, ComputedHousehold> = {}
    for (const h of households) {
      byApartment[h.apartmentCode] = h
    }

    const totalAreaM2 = dataset.households.reduce((sum, h) => sum + h.areaM2, 0)
    const dueCurrentPeriod = dataset.households.reduce((sum, h) => sum + h.areaM2 * 12000, 0)
    const paidCurrentPeriod = validReceipts.reduce(
      (sum, r) => sum + r.items.filter((i) => i.monthLabel === '11/2026').reduce((s, i) => s + i.amount, 0),
      0,
    )

    const countPaidFull = households.filter((h) => h.k11ComputedStatus === 'D').length
    const countPartial = households.filter((h) => h.k11ComputedStatus === 'T').length
    const countUnpaid = households.filter((h) => h.k11ComputedStatus === 'C').length
    const overdueHouseholds = households.filter((h) => h.overdueRemain > 0)
    const overdueSum = overdueHouseholds.reduce((sum, h) => sum + h.overdueRemain, 0)
    const totalDebtAll = households.reduce((sum, h) => sum + h.totalDebt, 0)
    const overdue3PlusHouseholds = overdueHouseholds.filter((h) => h.overduePeriodCount >= 3)
    const overdue3PlusSum = overdue3PlusHouseholds.reduce((sum, h) => sum + h.overdueRemain, 0)
    const receiptsTodayCount = validReceipts.filter((r) => r.day === 16).length

    // Daily & cumulative calculations (Nov 1-16 vs Oct 1-31)
    const currentDailyCollected = Array<number>(16).fill(0)
    const fullDay = Array<number>(16).fill(0)
    const partDay = Array<number>(16).fill(0)

    for (const r of validReceipts) {
      currentDailyCollected[r.day - 1] += r.items
        .filter((i) => i.monthLabel === '11/2026')
        .reduce((s, i) => s + i.amount, 0)
    }

    for (const h of households) {
      const rs = validReceipts.filter(
        (r) => r.apartmentCode === h.apartmentCode && r.items.some((i) => i.monthLabel === '11/2026'),
      )
      if (rs.length === 0) continue
      const maxDay = Math.max(...rs.map((r) => r.day)) - 1
      if (h.k11ComputedStatus === 'D') fullDay[maxDay]++
      else partDay[maxDay]++
    }

    const cumulative = (arr: number[]) => {
      let running = 0
      return arr.map((v) => (running += v))
    }

    const currentCumulativeCollected = cumulative(currentDailyCollected)
    const currentFullCounts = cumulative(fullDay)
    const partCum = cumulative(partDay)
    const currentUnpaidCounts = currentFullCounts.map((f, i) => 96 - f - partCum[i])

    const priorCollectionRates = BILLING_MONTHS.slice(0, 5).map((_m, mi) => {
      const rem = households.reduce(
        (sum, h) => sum + h.outstandingItems.filter((x) => x.monthIndex === mi).reduce((s, x) => s + x.remainAmount, 0),
        0,
      )
      return ((dueCurrentPeriod - rem) / dueCurrentPeriod) * 100
    })

    const octWeightSum = OCT_DAILY_WEIGHTS.reduce((a, b) => a + b, 0)
    const octScale = (dueCurrentPeriod * priorCollectionRates[4]) / 100 / octWeightSum
    const octoberDaily = OCT_DAILY_WEIGHTS.map((w) => w * octScale)
    const octoberCumulative = cumulative(octoberDaily)
    const octoberFullCounts = octoberCumulative.map((v) =>
      Math.round(((v / octoberCumulative[30]) * 96 * priorCollectionRates[4]) / 100 * 0.97),
    )
    const octoberUnpaidCounts = octoberFullCounts.map(
      (f, i) => 96 - f - Math.min(6, Math.round((i + 1) * 0.45)),
    )

    const historySnapshots = [1, 2, 3, 4, 5].map((m) => {
      const byHouse = households.map((h) => h.outstandingItems.filter((x) => x.monthIndex < m))
      return {
        sum: byHouse.reduce((sum, list) => sum + list.reduce((s, x) => s + x.remainAmount, 0), 0),
        count: byHouse.filter((list) => list.length > 0).length,
        sum3Plus: byHouse
          .filter((list) => new Set(list.map((x) => x.monthIndex)).size >= 3)
          .reduce((sum, list) => sum + list.reduce((s, x) => s + x.remainAmount, 0), 0),
      }
    })

    const fee6PeriodTotals = dataset.mandatoryFees.map((f) => {
      const dueTotal = totalAreaM2 * f.unitPrice * 6
      const remainingTotal = households.reduce(
        (sum, h) =>
          sum + h.outstandingItems.filter((x) => x.feeName === f.name).reduce((s, x) => s + x.remainAmount, 0),
        0,
      )
      const collectedTotal = dueTotal - remainingTotal
      return {
        key: f.key,
        name: f.name,
        dueTotal,
        collectedTotal,
        remainingTotal,
        ratePercent: Math.round((collectedTotal / dueTotal) * 100),
      }
    })

    const fees: ComputedFeeRow[] = [
      ...dataset.catalogFees.map((f): ComputedFeeRow => {
        const nextPrice = feeEdits[f.key]
        const active = f.status === 'HOAT_DONG'
        return {
          ...f,
          nextPrice,
          expectedPerPeriod: f.unitPrice > 0 && active ? f.unitPrice * totalAreaM2 : null,
          displayStatus: active ? 'Đang áp dụng' : 'Ngừng áp dụng',
          statusTone: active ? 'success' : 'neutral',
        }
      }),
      ...newFees.map((nf, idx): ComputedFeeRow => ({
        id: 100 + idx,
        key: nf.key,
        name: nf.name,
        type: 'BAT_BUOC',
        category: 'OTHER',
        unitPrice: nf.unitPrice,
        unit: 'VND/m2/thang',
        billingCycle: 'MONTHLY',
        effectiveFrom: '2026-12-01',
        status: 'HOAT_DONG',
        description: 'Áp dụng từ kỳ 12/2026',
        isPendingNextPeriod: true,
        expectedPerPeriod: nf.unitPrice * totalAreaM2,
        displayStatus: 'Từ kỳ 12',
        statusTone: 'info',
      })),
    ]

    const campaigns: ComputedCampaignRow[] = [
      ...dataset.campaigns,
      ...newCampaigns.map((c, idx) => ({
        id: 100 + idx,
        name: c.name,
        fromDate: '16/11/2026',
        toDate: c.toDate,
        baseHouseholds: 0,
        baseTotal: 0,
        open: true,
      })),
    ].map((c, index) => {
      const adds = campaignAdds[index] || []
      const extraHouseholds = new Set(adds.map((a) => a.apt)).size
      const extraAmount = adds.reduce((sum, a) => sum + a.amount, 0)
      return {
        index,
        id: c.id,
        name: c.name,
        fromDate: c.fromDate,
        toDate: c.toDate,
        participatingCount: c.baseHouseholds + extraHouseholds,
        totalCollected: c.baseTotal + extraAmount,
        open: c.open,
      }
    })

    const accounts: ComputedAccountRow[] = dataset.accounts.map((acc) => {
      const enabled = (acc.statusCode !== 'I') !== Boolean(accountFlips[acc.username])
      const effectiveStatus: 'A' | 'I' | 'L' = !enabled
        ? 'I'
        : acc.statusCode === 'I'
          ? 'A'
          : acc.statusCode
      return {
        ...acc,
        enabled,
        effectiveStatus,
        statusLabel:
          effectiveStatus === 'A'
            ? 'Hoạt động'
            : effectiveStatus === 'I'
              ? 'Đã tắt'
              : 'Tạm khóa đến 10:17',
      }
    })

    const auditLogs = [...sessionAuditLogs, ...dataset.initialAuditLogs]

    return {
      households,
      byApartment,
      receipts,
      validReceipts,
      fees,
      campaigns,
      accounts,
      auditLogs,
      totalAreaM2,
      dueCurrentPeriod,
      paidCurrentPeriod,
      countPaidFull,
      countPartial,
      countUnpaid,
      overdueHouseholds,
      overdueSum,
      totalDebtAll,
      overdue3PlusHouseholds,
      overdue3PlusSum,
      receiptsTodayCount,
      priorCollectionRates,
      octoberCumulative,
      octoberDaily,
      octoberFullCounts,
      octoberUnpaidCounts,
      currentDailyCollected,
      currentCumulativeCollected,
      currentFullCounts,
      currentUnpaidCounts,
      historySnapshots,
      fee6PeriodTotals,
    }
  }, [
    accountFlips,
    campaignAdds,
    cancelledReasons,
    dataset,
    feeEdits,
    newCampaigns,
    newFees,
    newReceipts,
    sessionAuditLogs,
  ])

  const openCollectDrawer = useCallback((apartmentCode: string) => {
    setDrawer({ type: 'collect', apartmentCode })
  }, [])

  const openReceiptDrawer = useCallback((receiptNumber: string, justMade = false) => {
    setDrawer({ type: 'receipt', receiptNumber, justMade })
  }, [])

  const openFeeDrawer = useCallback((feeKey: string | null, feeName: string, feePrice: number | null) => {
    setDrawer({ type: 'fee', feeKey, feeName, feePrice })
  }, [])

  const openDonateDrawer = useCallback((campaignIndex: number) => {
    setDrawer({ type: 'donate', campaignIndex })
  }, [])

  const openCampaignDrawer = useCallback(() => {
    setDrawer({ type: 'campaign' })
  }, [])

  const openAccountDrawer = useCallback(() => {
    setDrawer({ type: 'account' })
  }, [])

  const closeDrawer = useCallback(() => {
    setDrawer(null)
  }, [])

  const collectReceipt = useCallback(
    ({
      apartmentCode,
      itemIds,
      payerName,
      method,
    }: {
      apartmentCode: string
      itemIds: string[]
      payerName: string
      method: PaymentMethod
    }) => {
      const household = computed.byApartment[apartmentCode]
      if (!household) return
      const chosen = household.outstandingItems.filter((item) => itemIds.includes(item.id))
      if (chosen.length === 0 || !payerName.trim()) return

      const seq = dataset.receipts.length + 1 + newReceipts.length
      const receiptNumber = `PT-202611-${String(seq).padStart(4, '0')}`
      const timeStr = RECEIPT_TIMES[newReceipts.length % RECEIPT_TIMES.length]
      const newRec: SeedReceipt = {
        id: 1000 + seq,
        receiptNumber,
        day: 16,
        sortKey: 160941 + newReceipts.length,
        paidAtDisplay: `16/11/2026 ${timeStr}`,
        apartmentCode: household.apartmentCode,
        payerName: payerName.trim(),
        method,
        items: chosen.map((item) => ({
          dueKey: item.id,
          feeName: item.feeName,
          monthLabel: item.monthLabel,
          amount: item.remainAmount,
        })),
      }
      setNewReceipts((prev) => [newRec, ...prev])
      setDrawer({ type: 'receipt', receiptNumber, justMade: true })
      appendLog(`Lập phiếu ${receiptNumber} cho căn ${household.apartmentCode}`)
    },
    [appendLog, computed.byApartment, dataset.receipts.length, newReceipts.length],
  )

  const cancelReceipt = useCallback(
    (receiptNumber: string, reason: string) => {
      const trimmed = reason.trim()
      if (!trimmed) return
      setCancelledReasons((prev) => ({ ...prev, [receiptNumber]: trimmed }))
      appendLog(`Hủy phiếu ${receiptNumber} · ${trimmed}`)
      flash(`Đã hủy phiếu ${receiptNumber}`)
    },
    [appendLog, flash],
  )

  const remindApartment = useCallback(
    (apartmentCode: string) => {
      setRemindedApartments((prev) => ({ ...prev, [apartmentCode]: true }))
      flash(`Đã gửi nhắc nộp phí tới căn ${apartmentCode}`)
    },
    [flash],
  )

  const saveFee = useCallback(
    async ({
      key,
      name,
      unitPrice,
      confirmPriceWarning = false,
      calculationMethod = 'THEO_DIEN_TICH',
      vehicleType,
      startMonth,
    }: {
      key: string | null
      name: string
      unitPrice: number
      confirmPriceWarning?: boolean
      calculationMethod?: CalculationMethod
      vehicleType?: VehicleType
      startMonth?: string
    }): Promise<'saved' | 'confirm' | 'error'> => {
      const trimmedName = name.trim()

      if (liveMode) {
        // Đổi giá chỉ áp dụng từ kỳ sau; khoản mới không có giá cũ để giữ nên thu từ kỳ người dùng chọn.
        // Giá phí dịch vụ ngoài khung 2.500–16.500 cần người dùng xác nhận.
        const effectiveFrom = key ? firstDayOfNextMonthIso() : `${startMonth ?? todayIso().slice(0, 7)}-01`
        try {
          if (!key) {
            await api.post('/fees', {
              name: trimmedName,
              type: 'BAT_BUOC',
              category: 'OTHER',
              calculationMethod,
              ...(calculationMethod === 'THEO_SO_XE' ? { vehicleType } : {}),
              // Khoản nhập tay không có đơn giá: kế toán nhập số tiền từng hộ mỗi kỳ.
              ...(calculationMethod === 'NHAP_TAY' ? {} : { unitPrice }),
              billingCycle: 'MONTHLY',
              effectiveFrom,
              confirmPriceWarning,
            })
          } else {
            await api.patch(`/fees/${key}`, { unitPrice, effectiveFrom, confirmPriceWarning })
          }
        } catch (err) {
          // Form sẽ hiện ô xác nhận rồi cho lưu lại.
          if (getApiErrorBody(err)?.code === 'PRICE_WARNING_CONFIRMATION_REQUIRED') return 'confirm'
          flash(apiErrorMessage(err, 'Không lưu được khoản thu.'))
          return 'error' // giữ ngăn mở để người dùng sửa lại
        }
        await live.reloadFees()
        setDrawer(null)
        flash(`Đã lưu khoản thu, áp dụng từ kỳ ${isoToPeriod(effectiveFrom)}`)
        return 'saved'
      }

      if (!key) {
        setNewFees((prev) => [...prev, { key: `n${prev.length}`, name: trimmedName, unitPrice }])
        appendLog(`Thêm khoản thu ${trimmedName}`)
      } else {
        const feeRow = computed.fees.find((f) => f.key === key)
        setFeeEdits((prev) => ({ ...prev, [key]: unitPrice }))
        appendLog(`Đổi đơn giá ${feeRow?.name ?? trimmedName} từ kỳ 12/2026`)
      }
      setDrawer(null)
      flash('Đã lưu khoản thu')
      return 'saved'
    },
    [appendLog, computed.fees, flash, live, liveMode],
  )

  const recordDonation = useCallback(
    ({ campaignIndex, apartmentCode, amount }: { campaignIndex: number; apartmentCode: string; amount: number }) => {
      if (liveMode) {
        setDrawer(null)
        flash('Backend chưa có API ghi nhận đóng góp, chưa lưu được.')
        return
      }
      const camp = computed.campaigns[campaignIndex]
      const cleanApt = apartmentCode.trim().toUpperCase()
      if (!camp || !computed.byApartment[cleanApt] || amount <= 0) return

      setCampaignAdds((prev) => ({
        ...prev,
        [campaignIndex]: [...(prev[campaignIndex] || []), { apt: cleanApt, amount }],
      }))
      setDrawer(null)
      const formatted = `${Math.round(amount).toLocaleString('vi-VN')} đ`
      appendLog(`Ghi nhận ${formatted} từ căn ${cleanApt} cho ${camp.name}`)
      flash(`Đã ghi nhận ${formatted} từ căn ${cleanApt}`)
    },
    [appendLog, computed.byApartment, computed.campaigns, flash, liveMode],
  )

  const createCampaign = useCallback(
    async ({ name, endDate }: { name: string; endDate: string }) => {
      const trimmed = name.trim()
      const cleanEnd = endDate.trim()

      if (liveMode) {
        try {
          await api.post('/contribution-campaigns', {
            name: trimmed,
            startDate: todayIso(),
            endDate: displayToIso(cleanEnd),
          })
        } catch (err) {
          flash(apiErrorMessage(err, 'Không tạo được đợt đóng góp.'))
          return
        }
        await live.reloadCampaigns()
        setDrawer(null)
        flash(`Đã tạo đợt ${trimmed}`)
        return
      }

      setNewCampaigns((prev) => [...prev, { name: trimmed, toDate: cleanEnd }])
      setDrawer(null)
      appendLog(`Tạo đợt ${trimmed}`)
      flash(`Đã tạo đợt ${trimmed}`)
    },
    [appendLog, flash, live, liveMode],
  )

  const toggleAccount = useCallback(
    async (username: string) => {
      if (liveMode) {
        const target = live.accounts.find((a) => a.username === username)
        if (!target) return
        try {
          await api.patch(`/users/${target.id}/status`, { status: target.enabled ? 'INACTIVE' : 'ACTIVE' })
        } catch (err) {
          flash(apiErrorMessage(err, 'Không đổi được trạng thái tài khoản.'))
          return
        }
        await live.reloadAccounts()
        flash(`Đã ${target.enabled ? 'tắt' : 'bật'} tài khoản ${username}`)
        return
      }
      const target = computed.accounts.find((a) => a.username === username)
      const currentlyEnabled = target?.enabled ?? true
      setAccountFlips((prev) => ({ ...prev, [username]: !prev[username] }))
      appendLog(`${currentlyEnabled ? 'Tắt' : 'Bật'} tài khoản ${username}`)
    },
    [appendLog, computed.accounts, flash, live, liveMode],
  )

  const resetAccountPassword = useCallback(
    async (username: string) => {
      if (liveMode) {
        const target = live.accounts.find((a) => a.username === username)
        if (!target) return
        try {
          const { data } = await api.post<{ temporaryPassword: string }>(`/users/${target.id}/password-reset`)
          setDrawer({ type: 'tempPassword', username, password: data.temporaryPassword })
        } catch (err) {
          flash(apiErrorMessage(err, 'Không cấp được mật khẩu tạm.'))
          return
        }
        await live.reloadAccounts()
        return
      }
      setDrawer({ type: 'tempPassword', username, password: 'BM-7Q4K-29' })
      appendLog(`Cấp mật khẩu tạm cho ${username}`)
    },
    [appendLog, flash, live, liveMode],
  )

  const createAccount = useCallback(
    async (params: { fullName: string; username: string; role: UserRole; password: string; apartmentCode?: string }) => {
      const username = params.username.trim()
      if (!liveMode) {
        // Dữ liệu mẫu không có danh sách tài khoản để thêm vào.
        setDrawer(null)
        flash('Chế độ demo không lưu tài khoản mới')
        return true
      }
      const { apartmentCode, ...account } = params
      try {
        let householdId: number | undefined
        if (params.role === 'CU_DAN') {
          householdId = await findActiveHouseholdId(apartmentCode ?? '')
          if (householdId === undefined) {
            flash(`Không có hộ nào đang ở căn ${apartmentCode?.trim()}.`)
            return false
          }
        }
        await api.post('/users', { ...account, fullName: params.fullName.trim(), username, householdId })
      } catch (err) {
        flash(apiErrorMessage(err, 'Không tạo được tài khoản.'))
        return false
      }
      await live.reloadAccounts()
      setDrawer(null)
      flash(`Đã tạo tài khoản ${username}. Người dùng phải đổi mật khẩu ở lần đăng nhập đầu.`)
      return true
    },
    [flash, live, liveMode],
  )

  const changeAccountRole = useCallback(
    async (params: { id: number; username: string; role: UserRole; apartmentCode: string }) => {
      if (!liveMode) {
        flash('Chế độ demo không đổi được vai trò')
        return true
      }
      try {
        let householdId: number | undefined
        if (params.role === 'CU_DAN') {
          householdId = await findActiveHouseholdId(params.apartmentCode)
          if (householdId === undefined) {
            flash(`Không có hộ nào đang ở căn ${params.apartmentCode.trim()}.`)
            return false
          }
        }
        await api.patch(`/users/${params.id}/role`, { role: params.role, householdId })
      } catch (err) {
        flash(apiErrorMessage(err, 'Không đổi được vai trò.'))
        return false
      }
      await live.reloadAccounts()
      flash(`Đã đổi vai trò của ${params.username}`)
      return true
    },
    [flash, live, liveMode],
  )

  const isAccountEnabled = useCallback(
    (username: string) => {
      const acc = computed.accounts.find((a) => a.username.toLowerCase() === username.toLowerCase())
      return acc ? acc.enabled : true
    },
    [computed.accounts],
  )

  return (
    <BlueMoonContext.Provider
      value={{
        ...computed,
        ...(liveMode
          ? { fees: live.fees, campaigns: live.campaigns, accounts: live.accounts, auditLogs: live.auditLogs }
          : {}),
        liveMode,
        liveStatus: live.status,
        householdTotals: liveMode ? live.householdTotals : null,
        remindedApartments,
        drawer,
        toast,
        flash,
        openCollectDrawer,
        openReceiptDrawer,
        openFeeDrawer,
        openDonateDrawer,
        openCampaignDrawer,
        reloadCampaigns: live.reloadCampaigns,
        openAccountDrawer,
        closeDrawer,
        collectReceipt,
        cancelReceipt,
        remindApartment,
        saveFee,
        recordDonation,
        createCampaign,
        toggleAccount,
        resetAccountPassword,
        createAccount,
        changeAccountRole,
        isAccountEnabled,
      }}
    >
      {children}
    </BlueMoonContext.Provider>
  )
}
