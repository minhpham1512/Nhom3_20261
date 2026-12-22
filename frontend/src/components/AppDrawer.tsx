import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BILLING_MONTHS, ROLE_LABELS, type PaymentMethod } from '../features/bluemoon/seed'
import type { CalculationMethod, UserRole, VehicleType } from '@shared'
import { METHOD_LABEL, UNIT_LABEL } from '../features/fees/feeMethods'
import { VEHICLE_LABEL, VEHICLE_TYPES } from '../features/vehicles/vehiclesApi'
import {
  useBlueMoon,
  type ComputedCampaignRow,
  type ComputedHousehold,
  type ComputedReceipt,
} from '../features/bluemoon/useBlueMoon'
import { formatMoney } from '../features/bluemoon/format'
import { firstDayOfNextMonthIso, isoToDisplay, isoToPeriod, todayIso } from '../features/bluemoon/liveData'
import { DrawerShell, StatusBadge } from './BlueMoonUI'
import { ResidentMemberPicker, type PickedResident } from '../features/users/ResidentMemberPicker'
import { cn } from '../lib/cn'
import { INPUT_CLASS, LABEL_CLASS } from './formStyles'

const STATUS_TOOLTIPS = {
  D: 'Nộp đủ',
  T: 'Nộp thiếu',
  C: 'Chưa nộp',
} as const

const CollectDrawerContent: React.FC<{
  household: ComputedHousehold
  onClose: () => void
}> = ({ household, onClose }) => {
  const { collectReceipt, closeDrawer } = useBlueMoon()
  const navigate = useNavigate()

  const [unchecked, setUnchecked] = useState<Record<string, boolean>>({})
  const [payer, setPayer] = useState(household.headOfHouseholdName)
  const [method, setMethod] = useState<PaymentMethod>('Chuyển khoản')

  const chosenItems = household.outstandingItems.filter((item) => !unchecked[item.id])
  const totalSelected = chosenItems.reduce((sum, item) => sum + item.remainAmount, 0)
  const hasItems = household.outstandingItems.length > 0
  const canSubmit = !hasItems || (chosenItems.length > 0 && payer.trim().length > 0)

  const timeline = BILLING_MONTHS.map((m, mi) => {
    const items = household.outstandingItems.filter((x) => x.monthIndex === mi)
    const code = items.length === 0 ? 'D' : items.some((x) => x.paidAmount > 0) ? 'T' : 'C'
    return {
      label: `${m}/26`,
      code,
      colorVar:
        code === 'D'
          ? 'var(--timeline-done)'
          : code === 'T'
            ? 'var(--timeline-partial)'
            : 'var(--timeline-unpaid)',
      title: `Kỳ ${m}/2026: ${STATUS_TOOLTIPS[code]}`,
    }
  })

  const handlePrimary = () => {
    if (!hasItems) {
      onClose()
      return
    }
    if (!canSubmit) return
    collectReceipt({
      apartmentCode: household.apartmentCode,
      itemIds: chosenItems.map((i) => i.id),
      payerName: payer,
      method,
    })
  }

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <div className="flex items-center justify-between gap-[12px]">
          <div className="flex flex-col gap-[2px]">
            <span className="text-[14px] font-semibold text-[var(--text-primary)]">
              {household.headOfHouseholdName}
            </span>
            <span className="text-[12px] text-[var(--text-secondary)]">
              {household.areaM2} m² · tòa {household.tower}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              closeDrawer()
              navigate(`/households/${household.apartmentCode}`)
            }}
            className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
          >
            Hồ sơ hộ
          </button>
        </div>

        <div className="overflow-hidden rounded-[10px] border border-[var(--line-card)]">
          <div className="flex items-baseline justify-between border-b border-[var(--line-divider)] px-[14px] py-[12px]">
            <span className="text-[13px] text-[var(--text-secondary)]">Còn nợ</span>
            <span
              className={cn(
                'text-[22px] font-semibold tabular-nums',
                household.totalDebt > 0 ? 'text-[var(--danger-text)]' : 'text-[var(--success-text)]',
              )}
            >
              {formatMoney(household.totalDebt)}
            </span>
          </div>
          <div className="grid grid-cols-6">
            {timeline.map((t, idx) => (
              <div
                key={t.label}
                title={t.title}
                className={cn(
                  'flex flex-col items-center gap-[4px] py-[8px]',
                  idx > 0 && 'border-l border-[var(--line-row)]',
                )}
              >
                <span
                  className="h-[6px] w-[20px] rounded-full"
                  style={{ backgroundColor: t.colorVar }}
                />
                <span className="text-[11px] text-[var(--text-secondary)]">{t.label}</span>
              </div>
            ))}
          </div>
        </div>

        {hasItems ? (
          <>
            <fieldset className="m-0 flex flex-col border-0 p-0">
              <legend className="mb-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
                Khoản cần thu
              </legend>
              {household.outstandingItems.map((item) => {
                const checked = !unchecked[item.id]
                const note =
                  item.paidAmount > 0
                    ? ` · đã nộp ${formatMoney(item.paidAmount)}`
                    : item.monthIndex < 5
                      ? ' · quá hạn'
                      : ''
                return (
                  <label
                    key={item.id}
                    className="flex min-h-[46px] cursor-pointer items-center gap-[10px] border-b border-[var(--line-row)] px-[4px] py-[4px] hover:bg-[var(--bg-table-header)]"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setUnchecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="m-0 h-[17px] w-[17px] shrink-0 accent-[#1A4EBA]"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="text-[14px] text-[var(--text-primary)]">{item.feeName}</span>
                      <span
                        className={cn(
                          'text-[12px]',
                          item.monthIndex < 5
                            ? 'text-[var(--danger-text)]'
                            : 'text-[var(--text-secondary)]',
                        )}
                      >
                        Kỳ {item.monthLabel}
                        {note}
                      </span>
                    </span>
                    <span className="text-[14px] font-semibold whitespace-nowrap text-[var(--text-primary)] tabular-nums">
                      {formatMoney(item.remainAmount)}
                    </span>
                  </label>
                )
              })}
            </fieldset>

            <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
              Người nộp
              <input
                type="text"
                value={payer}
                onChange={(e) => setPayer(e.target.value)}
                className="h-[38px] rounded-[10px] border border-[var(--line-input)] bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]"
              />
            </label>

            <div role="radiogroup" aria-label="Hình thức" className="flex flex-col gap-[6px]">
              <span className="text-[13px] font-semibold text-[var(--text-primary)]">Hình thức</span>
              <div className="flex rounded-[10px] bg-[var(--bg-segmented)] p-[3px]">
                {(['Chuyển khoản', 'Tiền mặt'] as const).map((m) => {
                  const active = method === m
                  return (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setMethod(m)}
                      className={cn(
                        'h-[32px] flex-1 rounded-[8px] border-0 text-[13px] font-semibold transition-[background-color] duration-150',
                        active
                          ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-[var(--shadow-segmented)]'
                          : 'bg-transparent text-[var(--text-secondary)]',
                      )}
                    >
                      {m}
                    </button>
                  )
                })}
              </div>
            </div>
          </>
        ) : (
          <p className="m-0 rounded-[10px] bg-[var(--success-bg)] p-[14px] text-[14px] font-semibold text-[var(--success-text)]">
            Căn này đã nộp đủ tất cả các khoản.
          </p>
        )}
      </div>

      <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        <button
          type="button"
          disabled={!canSubmit}
          onClick={handlePrimary}
          className={cn(
            'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white transition-[background-color] duration-150',
            !canSubmit
              ? 'cursor-not-allowed bg-[var(--primary-disabled)]'
              : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
          )}
        >
          {!hasItems
            ? 'Đóng'
            : chosenItems.length > 0
              ? `Thu ${formatMoney(totalSelected)}`
              : 'Chọn ít nhất một khoản'}
        </button>
      </div>
    </>
  )
}

const ReceiptDrawerContent: React.FC<{
  receipt: ComputedReceipt
  justMade: boolean
  onClose: () => void
}> = ({ receipt, justMade, onClose }) => {
  const { byApartment, households, cancelReceipt, flash, openCollectDrawer } = useBlueMoon()
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [showNextBanner, setShowNextBanner] = useState(justMade)

  const hh = byApartment[receipt.apartmentCode]
  const nextHousehold =
    households.find((h) => h.k11ComputedStatus !== 'D' && h.apartmentCode !== receipt.apartmentCode) ??
    households.find((h) => h.totalDebt > 0 && h.apartmentCode !== receipt.apartmentCode)

  const meta = [
    { k: 'Ngày thu', v: receipt.paidAtDisplay },
    { k: 'Căn hộ', v: `${receipt.apartmentCode} · ${hh?.headOfHouseholdName ?? ''}` },
    { k: 'Người nộp', v: receipt.payerName },
    { k: 'Hình thức', v: receipt.method },
  ]

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        {showNextBanner && !receipt.cancelled && (
          <div
            role="status"
            className="flex items-center justify-between gap-[8px] rounded-[10px] bg-[var(--success-bg)] px-[12px] py-[10px] text-[14px] font-semibold text-[var(--success-text)]"
          >
            <span>Đã thu {formatMoney(receipt.totalAmount)}</span>
            {nextHousehold && (
              <button
                type="button"
                onClick={() => openCollectDrawer(nextHousehold.apartmentCode)}
                className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--success-text)] underline"
              >
                Thu căn tiếp theo
              </button>
            )}
          </div>
        )}

        <div className="overflow-hidden rounded-[10px] border border-[var(--line-card)]">
          <div className="flex items-center justify-between border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[14px] py-[10px]">
            <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
              {receipt.receiptNumber}
            </b>
            <StatusBadge tone={receipt.cancelled ? 'neutral' : 'success'}>
              {receipt.cancelled ? 'Đã hủy' : 'Hợp lệ'}
            </StatusBadge>
          </div>

          <dl className="m-0 grid grid-cols-[96px_1fr] text-[13px]">
            {meta.map((m) => (
              <React.Fragment key={m.k}>
                <dt className="border-b border-[var(--line-row)] px-[14px] py-[8px] text-[var(--text-secondary)]">
                  {m.k}
                </dt>
                <dd className="m-0 border-b border-[var(--line-row)] px-[14px] py-[8px] font-medium text-[var(--text-primary)]">
                  {m.v}
                </dd>
              </React.Fragment>
            ))}
          </dl>

          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th
                  scope="col"
                  className="h-[32px] px-[14px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Khoản
                </th>
                <th
                  scope="col"
                  className="px-[14px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Kỳ
                </th>
                <th
                  scope="col"
                  className="px-[14px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Số tiền
                </th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item, idx) => (
                <tr key={`${item.dueKey}-${idx}`}>
                  <td className="h-[36px] border-t border-[var(--line-row)] px-[14px] text-[var(--text-primary)]">
                    {item.feeName}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[14px] text-[var(--text-secondary-strong)]">
                    {item.monthLabel}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[14px] text-right text-[var(--text-primary)] tabular-nums">
                    {formatMoney(item.amount)}
                  </td>
                </tr>
              ))}
              <tr>
                <th
                  scope="row"
                  colSpan={2}
                  className="h-[44px] border-t border-[var(--text-primary)] px-[14px] text-left text-[14px] font-semibold text-[var(--text-primary)]"
                >
                  Tổng cộng
                </th>
                <td
                  className={cn(
                    'border-t border-[var(--text-primary)] px-[14px] text-right text-[16px] font-bold text-[var(--text-primary)] tabular-nums',
                    receipt.cancelled && 'line-through',
                  )}
                >
                  {formatMoney(receipt.totalAmount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {receipt.cancelled && (
          <p className="m-0 text-[13px] text-[var(--text-secondary-strong)]">
            <b className="font-semibold">Lý do hủy:</b> {receipt.cancellationReason}
          </p>
        )}

        {cancelOpen && !receipt.cancelled && (
          <div className="flex flex-col gap-[8px] rounded-[10px] bg-[var(--danger-panel-bg)] p-[14px]">
            <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
              Lý do hủy phiếu
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="ví dụ: Ghi nhầm căn hộ"
                className="h-[64px] resize-none rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[10px] py-[8px] text-[14px] font-normal text-[var(--text-primary)]"
              />
            </label>
            <p className="m-0 text-[12px] text-[var(--text-secondary-strong)]">
              Các khoản trên phiếu sẽ trở lại trạng thái còn nợ. Không hoàn tác được.
            </p>
          </div>
        )}
      </div>

      <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        {receipt.cancelled ? (
          <button
            type="button"
            onClick={onClose}
            className="h-[42px] flex-1 rounded-[10px] border-0 bg-[var(--primary)] text-[15px] font-semibold text-white hover:bg-[var(--primary-hover)]"
          >
            Đóng
          </button>
        ) : cancelOpen ? (
          <>
            <button
              type="button"
              onClick={() => {
                setCancelOpen(false)
                setReason('')
              }}
              className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
            >
              Giữ phiếu
            </button>
            <button
              type="button"
              disabled={!reason.trim()}
              onClick={() => {
                if (!reason.trim()) return
                cancelReceipt(receipt.receiptNumber, reason)
                setCancelOpen(false)
                setReason('')
                setShowNextBanner(false)
              }}
              className={cn(
                'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white',
                !reason.trim()
                  ? 'cursor-not-allowed bg-[var(--primary-disabled)]'
                  : 'bg-[var(--danger-btn)] hover:brightness-95',
              )}
            >
              Xác nhận hủy phiếu
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => setCancelOpen(true)}
              className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
            >
              Hủy phiếu…
            </button>
            <button
              type="button"
              onClick={() => flash(`Đã gửi ${receipt.receiptNumber} tới máy in`)}
              className="h-[42px] flex-1 rounded-[10px] border-0 bg-[var(--primary)] text-[15px] font-semibold text-white hover:bg-[var(--primary-hover)]"
            >
              In phiếu
            </button>
          </>
        )}
      </div>
    </>
  )
}

const FeeDrawerContent: React.FC<{
  feeKey: string | null
  initialName: string
  initialPrice: number | null
  onClose: () => void
}> = ({ feeKey, initialName, initialPrice, onClose }) => {
  const { totalAreaM2, householdTotals, saveFee, liveMode, fees } = useBlueMoon()
  const isNew = !feeKey

  const [name, setName] = useState(initialName)
  const [priceStr, setPriceStr] = useState(initialPrice ? String(initialPrice) : '')
  const [saving, setSaving] = useState(false)
  const editingFee = fees.find((f) => f.key === feeKey)
  const [method, setMethod] = useState<CalculationMethod>(editingFee?.calculationMethod ?? 'THEO_DIEN_TICH')
  const [vehicleType, setVehicleType] = useState<VehicleType>('XE_MAY')
  // Kỳ bắt đầu thu của khoản mới; đổi giá khoản đã có thì luôn từ kỳ sau.
  const [startMonth, setStartMonth] = useState(() => todayIso().slice(0, 7))
  const isManual = method === 'NHAP_TAY'
  const unit = UNIT_LABEL[method]
  // Người dùng đã xác nhận vẫn dùng đơn giá ngoài khung.
  const [confirmed, setConfirmed] = useState(false)
  // Backend yêu cầu xác nhận dù form chưa thấy giá ngoài khung (khung ở backend có thể khác).
  const [serverAsksConfirm, setServerAsksConfirm] = useState(false)

  const parsedPrice = Number.parseInt(priceStr.replace(/\D/g, ''), 10) || 0
  const inRange = parsedPrice >= 2500 && parsedPrice <= 16500
  // Dữ liệu thật làm theo backend: khung giá chỉ áp cho phí dịch vụ, vượt khung thì cần xác nhận.
  // Khoản mới tạo ở đây là "khoản thu khác" nên không bị giới hạn khung.
  const category = isNew ? 'OTHER' : editingFee?.category
  const rangeApplies = !liveMode || category === 'SERVICE_FEE'
  const needsConfirm = liveMode && ((rangeApplies && parsedPrice > 0 && !inRange) || serverAsksConfirm)
  const priceOk = isManual || (liveMode ? parsedPrice > 0 && (!needsConfirm || confirmed) : inRange)
  const nameOk = !isNew || name.trim().length > 1
  const canSave = priceOk && nameOk && (!isNew || Boolean(startMonth)) && !saving

  const changePrice = (value: string) => {
    setPriceStr(value)
    setConfirmed(false)
    setServerAsksConfirm(false)
  }

  const handleSave = async () => {
    if (!canSave) return
    setSaving(true)
    try {
      const result = await saveFee({
        key: feeKey,
        name,
        unitPrice: parsedPrice,
        confirmPriceWarning: needsConfirm && confirmed,
        calculationMethod: method,
        vehicleType: method === 'THEO_SO_XE' ? vehicleType : undefined,
        startMonth: isNew ? startMonth : undefined,
      })
      if (result === 'confirm') {
        setServerAsksConfirm(true)
        setConfirmed(false)
      }
    } finally {
      setSaving(false)
    }
  }

  const priceHint = !priceStr
    ? rangeApplies
      ? 'Khung cho phép 2.500 – 16.500 đ/m².'
      : `Nhập đơn giá theo ${unit}.`
    : liveMode
      ? parsedPrice <= 0
        ? 'Đơn giá phải lớn hơn 0.'
        : needsConfirm
          ? 'Đơn giá phí dịch vụ nằm ngoài khung 2.500 – 16.500 đ/m². Kiểm tra lại hoặc xác nhận bên dưới.'
          : rangeApplies
            ? 'Khung cho phép 2.500 – 16.500 đ/m².'
            : `Nhập đơn giá theo ${unit}.`
      : inRange
        ? 'Khung cho phép 2.500 – 16.500 đ/m².'
        : 'Đơn giá phải trong khung 2.500 – 16.500 đ/m².'
  const hintTone = !priceStr
    ? 'normal'
    : liveMode
      ? parsedPrice <= 0
        ? 'danger'
        : needsConfirm
          ? 'warning'
          : 'normal'
      : inRange
        ? 'normal'
        : 'danger'

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        {isNew && (
          <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
            Tên khoản thu
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ví dụ: Phí gửi xe máy"
              className="h-[38px] rounded-[10px] border border-[var(--line-input)] bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]"
            />
          </label>
        )}

        {isNew && liveMode && (
          <label className={LABEL_CLASS}>
            Cách tính
            <select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value as CalculationMethod)
                changePrice('')
              }}
              className={INPUT_CLASS}
            >
              {(Object.keys(METHOD_LABEL) as CalculationMethod[]).map((m) => (
                <option key={m} value={m}>
                  {METHOD_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
        )}

        {isNew && method === 'THEO_SO_XE' && (
          <label className={LABEL_CLASS}>
            Loại xe
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as VehicleType)}
              className={INPUT_CLASS}
            >
              {VEHICLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {VEHICLE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
        )}

        {isNew && liveMode && (
          <label className={LABEL_CLASS}>
            Thu từ kỳ
            <input
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>
        )}

        {!isManual && (
        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
          Đơn giá ({unit})
          <input
            type="text"
            inputMode="numeric"
            value={priceStr}
            onChange={(e) => changePrice(e.target.value.replace(/[^\d.]/g, ''))}
            className={cn(
              'h-[38px] rounded-[10px] border bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]',
              hintTone === 'danger'
                ? 'border-[var(--danger-btn)]'
                : hintTone === 'warning'
                  ? 'border-[var(--warning-text)]'
                  : 'border-[var(--line-input)]',
            )}
          />
          <span
            className={cn(
              'text-[12px] font-normal',
              hintTone === 'danger'
                ? 'text-[var(--danger-text)]'
                : hintTone === 'warning'
                  ? 'text-[var(--warning-text)]'
                  : 'text-[var(--text-secondary)]',
            )}
          >
            {priceHint}
          </span>
        </label>
        )}

        {needsConfirm && parsedPrice > 0 && (
          <label className="flex items-start gap-[10px] rounded-[10px] border border-[var(--warning-text)] px-[14px] py-[12px] text-[13px] leading-[19px] text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              className="mt-[2px] h-[16px] w-[16px] shrink-0 accent-[var(--primary)]"
            />
            <span>
              Tôi đã kiểm tra, vẫn dùng đơn giá {parsedPrice.toLocaleString('vi-VN')} đ/m² cho kỳ sau.
            </span>
          </label>
        )}

        <div className="rounded-[10px] bg-[var(--bg-page)] px-[14px] py-[12px] text-[13px] leading-[19px] text-[var(--text-secondary-strong)]">
          {isManual
            ? 'Không có đơn giá. Sau khi lưu, nhập số tiền từng hộ ở trang Điện, nước, internet.'
            : liveMode
            ? `${isNew && !startMonth ? 'Chọn kỳ bắt đầu thu.' : `Áp dụng từ kỳ ${isoToPeriod(isNew ? startMonth : firstDayOfNextMonthIso())}.`}${
                method === 'THEO_DIEN_TICH' && priceOk && householdTotals
                  ? ` Dự kiến mỗi kỳ: ${formatMoney(Math.round(parsedPrice * householdTotals.areaM2))} cho ${householdTotals.count} hộ đang ở.`
                  : ''
              } ${
                isNew
                  ? 'Nếu kỳ đó đã lập danh sách phải nộp, hãy lập lại để thêm khoản này.'
                  : 'Kỳ đang thu giữ nguyên đơn giá cũ.'
              }`
            : priceOk
              ? `Áp dụng từ kỳ 12/2026. Dự kiến mỗi kỳ: ${formatMoney(parsedPrice * totalAreaM2)} cho 96 căn. Kỳ 11 giữ nguyên.`
              : 'Nhập đơn giá để xem số tiền dự kiến mỗi kỳ.'}
        </div>
      </div>

      <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        <button
          type="button"
          onClick={onClose}
          className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
        >
          Hủy
        </button>
        <button
          type="button"
          disabled={!canSave}
          onClick={handleSave}
          className={cn(
            'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white',
            !canSave
              ? 'cursor-not-allowed bg-[var(--primary-disabled)]'
              : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
          )}
        >
          Lưu
        </button>
      </div>
    </>
  )
}

const DonateDrawerContent: React.FC<{
  campaign: ComputedCampaignRow
  onClose: () => void
}> = ({ campaign, onClose }) => {
  const { byApartment, recordDonation } = useBlueMoon()
  const [aptInput, setAptInput] = useState('')
  const [amtRaw, setAmtRaw] = useState('')

  const cleanApt = aptInput.trim().toUpperCase()
  const matchedHousehold = byApartment[cleanApt]
  const aptOk = Boolean(matchedHousehold)
  const amount = Number.parseInt(amtRaw.replace(/\D/g, ''), 10) || 0
  const formattedAmt = amtRaw ? amount.toLocaleString('vi-VN') : ''
  const canSubmit = aptOk && amount > 0

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
          Căn hộ
          <input
            type="text"
            value={aptInput}
            onChange={(e) => setAptInput(e.target.value)}
            placeholder="ví dụ: 12A01"
            className={cn(
              'font-mono-code h-[38px] rounded-[10px] border bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]',
              cleanApt && !aptOk ? 'border-[var(--danger-btn)]' : 'border-[var(--line-input)]',
            )}
          />
          <span
            className={cn(
              'text-[12px] font-normal',
              cleanApt && !aptOk ? 'text-[var(--danger-text)]' : 'text-[var(--text-secondary)]',
            )}
          >
            {!cleanApt
              ? 'Mã căn gồm tầng, tòa và số căn.'
              : matchedHousehold
                ? matchedHousehold.headOfHouseholdName
                : `Không có căn ${cleanApt}.`}
          </span>
        </label>

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
          Số tiền (đ)
          <input
            type="text"
            inputMode="numeric"
            value={formattedAmt}
            onChange={(e) => setAmtRaw(e.target.value.replace(/\D/g, ''))}
            placeholder="ví dụ: 200000"
            className="h-[38px] rounded-[10px] border border-[var(--line-input)] bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]"
          />
        </label>

        <div className="flex flex-wrap gap-[6px]">
          {[100000, 200000, 500000, 1000000].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setAmtRaw(String(v))}
              className="h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[10px] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
            >
              {formatMoney(v)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        <button
          type="button"
          onClick={onClose}
          className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
        >
          Hủy
        </button>
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => {
            if (!canSubmit) return
            recordDonation({ campaignIndex: campaign.index, apartmentCode: cleanApt, amount })
          }}
          className={cn(
            'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white',
            !canSubmit
              ? 'cursor-not-allowed bg-[var(--primary-disabled)]'
              : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
          )}
        >
          {amount > 0 ? `Ghi nhận ${formatMoney(amount)}` : 'Ghi nhận'}
        </button>
      </div>
    </>
  )
}

function isValidDdMmYyyy(value: string): boolean {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim())
  if (!m) return false
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return false
  const d = new Date(year, month - 1, day)
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
}

const CampaignDrawerContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { createCampaign, liveMode } = useBlueMoon()
  const [name, setName] = useState('')
  const [endDate, setEndDate] = useState('')
  const [saving, setSaving] = useState(false)

  const ok = name.trim().length > 2 && isValidDdMmYyyy(endDate) && !saving

  const handleSubmit = async () => {
    if (!ok) return
    setSaving(true)
    try {
      await createCampaign({ name, endDate })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
          Tên đợt
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="ví dụ: Quỹ khuyến học 2027"
            className="h-[38px] rounded-[10px] border border-[var(--line-input)] bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]"
          />
        </label>

        <label className="flex flex-col gap-[6px] text-[13px] font-semibold text-[var(--text-primary)]">
          Kết thúc ngày
          <input
            type="text"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            placeholder="dd/mm/yyyy"
            className="h-[38px] rounded-[10px] border border-[var(--line-input)] bg-transparent px-[12px] text-[14px] font-normal text-[var(--text-primary)]"
          />
        </label>

        <p className="m-0 text-[12px] text-[var(--text-secondary)]">
          Đợt mở từ hôm nay {liveMode ? isoToDisplay(todayIso()) : '16/11/2026'}. Đóng góp là tự nguyện, không tính vào công nợ.
        </p>
      </div>

      <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        <button
          type="button"
          onClick={onClose}
          className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
        >
          Hủy
        </button>
        <button
          type="button"
          disabled={!ok}
          onClick={handleSubmit}
          className={cn(
            'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white',
            !ok
              ? 'cursor-not-allowed bg-[var(--primary-disabled)]'
              : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
          )}
        >
          Tạo đợt
        </button>
      </div>
    </>
  )
}


const AccountDrawerContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { createAccount } = useBlueMoon()
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<UserRole>('KE_TOAN')
  const [password, setPassword] = useState('')
  const [householdId, setHouseholdId] = useState<number | null>(null)
  const [pickedMember, setPickedMember] = useState<PickedResident | null>(null)
  const [saving, setSaving] = useState(false)

  const isResident = role === 'CU_DAN'
  // Cùng luật với backend (auth.schema.ts). Người dùng sẽ phải đổi mật khẩu này ở lần đăng nhập đầu.
  const usernameOk = /^\S{3,50}$/.test(username.trim())
  const passwordOk = password.length >= 8 && /\p{L}/u.test(password) && /\d/.test(password)
  const residentOk = !isResident || (householdId !== null && pickedMember !== null)
  const nameOk = isResident ? pickedMember !== null : fullName.trim().length > 0
  const ok = nameOk && usernameOk && passwordOk && residentOk && !saving

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole)
    if (nextRole !== 'CU_DAN') {
      setHouseholdId(null)
      setPickedMember(null)
    }
  }

  const handleSubmit = async () => {
    if (!ok) return
    setSaving(true)
    try {
      await createAccount({
        fullName: isResident ? (pickedMember?.fullName ?? '') : fullName,
        username,
        role,
        password,
        householdId: isResident ? (householdId ?? undefined) : undefined,
        memberId: isResident ? (pickedMember?.id ?? undefined) : undefined,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className={LABEL_CLASS}>
          Vai trò
          <select value={role} onChange={(e) => handleRoleChange(e.target.value as UserRole)} className={INPUT_CLASS}>
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>

        {isResident ? (
          <ResidentMemberPicker
            householdId={householdId}
            memberId={pickedMember?.id ?? null}
            onChangeHousehold={setHouseholdId}
            onChangeMember={setPickedMember}
          />
        ) : (
          <label className={LABEL_CLASS}>
            Họ tên
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="ví dụ: Nguyễn Thu Hà"
              className={INPUT_CLASS}
            />
          </label>
        )}

        <label className={LABEL_CLASS}>
          Tên đăng nhập
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={isResident ? 'ví dụ: cudan12a05' : 'ví dụ: ketoan02'}
            autoComplete="off"
            className={INPUT_CLASS}
          />
          <span className={cn('text-[12px] font-normal', username && !usernameOk ? 'text-[var(--danger-text)]' : 'text-[var(--text-secondary)]')}>
            3 – 50 ký tự, không có dấu cách.
          </span>
        </label>

        <label className={LABEL_CLASS}>
          Mật khẩu ban đầu
          <input
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className={INPUT_CLASS}
          />
          <span className={cn('text-[12px] font-normal', password && !passwordOk ? 'text-[var(--danger-text)]' : 'text-[var(--text-secondary)]')}>
            Tối thiểu 8 ký tự, có cả chữ và số. Người dùng phải đổi ở lần đăng nhập đầu.
          </span>
        </label>
      </div>

      <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        <button
          type="button"
          onClick={onClose}
          className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
        >
          Hủy
        </button>
        <button
          type="button"
          disabled={!ok}
          onClick={handleSubmit}
          className={cn(
            'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white',
            !ok ? 'cursor-not-allowed bg-[var(--primary-disabled)]' : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
          )}
        >
          Tạo tài khoản
        </button>
      </div>
    </>
  )
}

const TempPasswordDrawerContent: React.FC<{ username: string; password: string; onClose: () => void }> = ({
  username,
  password,
  onClose,
}) => {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password)
      setCopied(true)
    } catch {
      setCopied(false) // trình duyệt chặn clipboard: người dùng vẫn chép tay được
    }
  }

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <p className="m-0 text-[14px] leading-[21px] text-[var(--text-primary)]">
          Mật khẩu tạm cho <strong>{username}</strong>. Gửi cho người dùng qua kênh riêng; họ phải đổi mật khẩu ngay khi đăng nhập.
        </p>
        <div className="flex items-center gap-[8px]">
          <code className="flex h-[44px] flex-1 items-center rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-page)] px-[14px] font-mono text-[18px] tracking-[1px] text-[var(--text-primary)] select-all">
            {password}
          </code>
          <button
            type="button"
            onClick={copy}
            className="h-[44px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
          >
            {copied ? 'Đã chép' : 'Chép'}
          </button>
        </div>
        <p className="m-0 text-[12px] text-[var(--text-secondary)]">Đóng ngăn này thì không xem lại được mật khẩu.</p>
      </div>

      <div className="flex shrink-0 border-t border-[var(--line-divider)] px-[20px] py-[14px]">
        <button
          type="button"
          onClick={onClose}
          className="h-[42px] flex-1 rounded-[10px] border-0 bg-[var(--primary)] text-[15px] font-semibold text-white hover:bg-[var(--primary-hover)]"
        >
          Xong
        </button>
      </div>
    </>
  )
}

export const AppDrawer: React.FC = () => {
  const { drawer, closeDrawer, byApartment, receipts, campaigns } = useBlueMoon()

  if (!drawer) return null

  let kicker = ''
  let title = ''
  let body: React.ReactNode = null

  if (drawer.type === 'collect') {
    const hh = byApartment[drawer.apartmentCode]
    if (!hh) return null
    kicker = 'Thu tiền'
    title = `Căn ${hh.apartmentCode}`
    body = <CollectDrawerContent key={hh.apartmentCode} household={hh} onClose={closeDrawer} />
  } else if (drawer.type === 'receipt') {
    const receipt = receipts.find((r) => r.receiptNumber === drawer.receiptNumber) ?? receipts[0]
    if (!receipt) return null
    kicker = 'Phiếu thu'
    title = receipt.receiptNumber
    body = (
      <ReceiptDrawerContent
        key={receipt.receiptNumber}
        receipt={receipt}
        justMade={Boolean(drawer.justMade)}
        onClose={closeDrawer}
      />
    )
  } else if (drawer.type === 'fee') {
    kicker = drawer.feeKey ? 'Sửa khoản thu' : 'Thêm khoản thu'
    title = drawer.feeKey ? drawer.feeName : 'Khoản mới'
    body = (
      <FeeDrawerContent
        key={drawer.feeKey ?? 'new-fee'}
        feeKey={drawer.feeKey}
        initialName={drawer.feeName}
        initialPrice={drawer.feePrice}
        onClose={closeDrawer}
      />
    )
  } else if (drawer.type === 'donate') {
    const camp = campaigns[drawer.campaignIndex]
    if (!camp) return null
    kicker = 'Ghi nhận đóng góp'
    title = camp.name
    body = <DonateDrawerContent key={camp.index} campaign={camp} onClose={closeDrawer} />
  } else if (drawer.type === 'campaign') {
    kicker = 'Đợt đóng góp'
    title = 'Tạo đợt mới'
    body = <CampaignDrawerContent key="new-camp" onClose={closeDrawer} />
  } else if (drawer.type === 'account') {
    kicker = 'Tài khoản'
    title = 'Thêm tài khoản'
    body = <AccountDrawerContent key="new-account" onClose={closeDrawer} />
  } else if (drawer.type === 'tempPassword') {
    kicker = 'Cấp mật khẩu tạm'
    title = drawer.username
    body = (
      <TempPasswordDrawerContent
        key={drawer.password}
        username={drawer.username}
        password={drawer.password}
        onClose={closeDrawer}
      />
    )
  }

  return (
    <DrawerShell kicker={kicker} title={title} onClose={closeDrawer}>
      {body}
    </DrawerShell>
  )
}
