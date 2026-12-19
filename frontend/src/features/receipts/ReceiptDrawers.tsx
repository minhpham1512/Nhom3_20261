import React, { useDeferredValue, useState } from 'react'
import type { Due, GenerateDuesResponse, Receipt } from '@shared'
import { DrawerFooter, DrawerShell, SearchInput, StatusBadge } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { formatMoney } from '../bluemoon/format'
import { useHouseholdList } from '../households/householdsApi'
import {
  billingApi,
  currentMonth,
  dateTimeDisplay,
  DUE_STATUS_META,
  monthLabel,
  useOutstandingDues,
  useReceipt,
} from './receiptsApi'

const FormError: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>
      {message}
    </p>
  ) : null

/** Chạy lệnh lưu: khóa nút trong lúc gửi, lỗi backend hiện trong form. */
function useSubmit() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (action: () => Promise<void>, fallback: string) => {
    setSaving(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(apiErrorMessage(err, fallback))
    } finally {
      setSaving(false)
    }
  }
  return { saving, error, submit }
}

const SECTION_TITLE = 'm-0 text-[13px] font-semibold tracking-[0.05em] uppercase text-[var(--text-secondary)]'

/* ---------- Lập danh sách phải nộp theo tháng (US17) ---------- */

export const GenerateDuesDrawer: React.FC<{
  onClose: () => void
  onDone: (result: GenerateDuesResponse) => void
}> = ({ onClose, onDone }) => {
  const [month, setMonth] = useState(currentMonth())
  const [dueDate, setDueDate] = useState(`${currentMonth()}-15`)
  const { saving, error, submit } = useSubmit()

  const problem = !month ? 'Chọn kỳ thu.' : dueDate && dueDate.slice(0, 7) < month ? 'Hạn nộp không được trước kỳ thu.' : null

  const handleSave = () =>
    submit(async () => {
      onDone(await billingApi.generateDues({ month, ...(dueDate ? { dueDate } : {}) }))
    }, 'Không lập được danh sách phải nộp.')

  return (
    <DrawerShell kicker="Khoản phải nộp" title="Lập danh sách kỳ" onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className={LABEL_CLASS}>
          Kỳ thu
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={INPUT_CLASS} />
          <span className={HINT_CLASS}>
            Mỗi hộ đang ở × mỗi khoản thu bắt buộc đang áp dụng. Số tiền = đơn giá × diện tích, làm tròn đến đồng.
          </span>
        </label>
        <label className={LABEL_CLASS}>
          Hạn nộp
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={INPUT_CLASS} />
          <span className={HINT_CLASS}>Có thể bỏ trống.</span>
        </label>
        <p className={cn(HINT_CLASS, 'm-0')}>
          Lập lại cho cùng kỳ chỉ thêm các khoản còn thiếu (ví dụ hộ mới chuyển đến), không tạo trùng.
        </p>
        <FormError message={error ?? problem} />
      </div>
      <DrawerFooter onCancel={onClose} primaryLabel={saving ? 'Đang lập…' : 'Lập danh sách'} onPrimary={handleSave} disabled={!!problem || saving} />
    </DrawerShell>
  )
}

/* ---------- Thu phí (US18) ---------- */

interface LineState {
  checked: boolean
  amount: string
}

/** Chọn hộ → chọn các khoản còn nợ → nhập số tiền (được nộp thiếu) → tạo phiếu. */
export const CollectDrawer: React.FC<{
  onClose: () => void
  onCreated: (r: Receipt) => void
  /** Hộ chọn sẵn, ví dụ khi bấm "Thu tiền" ở trang Công nợ. */
  initialHousehold?: { id: number; apartmentCode: string; headName?: string }
}> = ({ onClose, onCreated, initialHousehold }) => {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [household, setHousehold] = useState<{ id: number; apartmentCode: string; headName?: string } | null>(
    initialHousehold ?? null,
  )

  const households = useHouseholdList({ q: deferredQuery, status: 'ALL', page: 1 })
  const dues = useOutstandingDues(household?.id ?? null)

  return (
    <DrawerShell kicker="Thu phí" title={household ? `Căn ${household.apartmentCode}` : 'Chọn hộ'} onClose={onClose}>
      {household === null ? (
        <div className="flex-1 space-y-[12px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
          <SearchInput ariaLabel="Tìm hộ" value={query} onChange={setQuery} placeholder="Mã căn, mã hộ khẩu, tên…" className="sm:w-full" />
          {households.error && <FormError message={households.error} />}
          <ul className="m-0 list-none divide-y divide-[var(--line-row)] p-0">
            {(households.data?.items ?? []).map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => setHousehold({ id: h.id, apartmentCode: h.apartmentCode, headName: h.headOfHouseholdName })}
                  className="flex w-full items-center justify-between gap-[12px] border-0 bg-transparent px-[4px] py-[10px] text-left text-[14px] hover:bg-[var(--bg-surface-subtle)]"
                >
                  <span>
                    <b className="font-mono-code text-[13px]">{h.apartmentCode}</b> · {h.headOfHouseholdName || '—'}
                  </span>
                  {h.status !== 'DANG_O' && <StatusBadge tone="neutral">Đã chuyển đi</StatusBadge>}
                </button>
              </li>
            ))}
          </ul>
          {households.loading && !households.data && <p className={HINT_CLASS}>Đang tải…</p>}
        </div>
      ) : dues.data === null ? (
        <p className="m-0 flex-1 px-[20px] py-[28px] text-center text-[14px] text-[var(--text-secondary)]">
          {dues.error ?? 'Đang tải các khoản còn nợ…'}
        </p>
      ) : (
        <CollectForm
          key={household.id}
          householdId={household.id}
          defaultPayer={household.headName ?? ''}
          dues={dues.data}
          onBack={() => setHousehold(null)}
          onCreated={onCreated}
        />
      )}
    </DrawerShell>
  )
}

const CollectForm: React.FC<{
  householdId: number
  defaultPayer: string
  dues: Due[]
  onBack: () => void
  onCreated: (r: Receipt) => void
}> = ({ householdId, defaultPayer, dues, onBack, onCreated }) => {
  // Mặc định chọn tất cả và thu đủ số còn lại của từng khoản
  const [lines, setLines] = useState<Record<number, LineState>>(() =>
    Object.fromEntries(dues.map((d) => [d.id, { checked: true, amount: String(d.amountRemaining) }])),
  )
  const [payerName, setPayerName] = useState(defaultPayer)
  const [note, setNote] = useState('')
  const { saving, error, submit } = useSubmit()

  const selected = dues
    .filter((d) => lines[d.id]?.checked)
    .map((d) => ({ due: d, amount: Number(lines[d.id]!.amount.replace(/\D/g, '')) }))
  const total = selected.reduce((s, x) => s + x.amount, 0)
  const bad = selected.find((x) => !Number.isInteger(x.amount) || x.amount <= 0 || x.amount > x.due.amountRemaining)
  const problem =
    selected.length === 0
      ? 'Chọn ít nhất một khoản.'
      : bad
        ? `${bad.due.feeName} kỳ ${monthLabel(bad.due.month)}: số tiền phải từ 1 đến ${formatMoney(bad.due.amountRemaining)}.`
        : !payerName.trim()
          ? 'Nhập tên người nộp.'
          : null

  const setLine = (id: number, patch: Partial<LineState>) => setLines((prev) => ({ ...prev, [id]: { ...prev[id]!, ...patch } }))

  const handleSave = () =>
    submit(async () => {
      const receipt = await billingApi.createReceipt({
        householdId,
        payerName: payerName.trim(),
        ...(note.trim() ? { note: note.trim() } : {}),
        items: selected.map((x) => ({ dueId: x.due.id, amount: x.amount })),
      })
      onCreated(receipt)
    }, 'Không tạo được phiếu thu.')

  return (
    <>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <button type="button" onClick={onBack} className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline">
          ← Chọn hộ khác
        </button>

        {dues.length === 0 ? (
          <p className="m-0 text-[14px] text-[var(--text-secondary)]">Hộ này không còn khoản nào phải nộp.</p>
        ) : (
          <>
            <h3 className={SECTION_TITLE}>Các khoản còn nợ</h3>
            <ul className="m-0 list-none space-y-[10px] p-0">
              {dues.map((d) => {
                const line = lines[d.id]!
                return (
                  <li key={d.id} className="rounded-[10px] border border-[var(--line-divider)] px-[12px] py-[10px]">
                    <label className="flex items-start gap-[10px] text-[14px]">
                      <input
                        type="checkbox"
                        checked={line.checked}
                        onChange={(e) => setLine(d.id, { checked: e.target.checked })}
                        className="mt-[3px]"
                      />
                      <span className="flex-1">
                        <b className="font-semibold">{d.feeName}</b> · kỳ {monthLabel(d.month)}
                        <span className="block text-[12px] text-[var(--text-secondary)]">
                          Phải nộp {formatMoney(d.amountDue)} · còn {formatMoney(d.amountRemaining)}
                        </span>
                      </span>
                      <StatusBadge tone={DUE_STATUS_META[d.status].tone}>{DUE_STATUS_META[d.status].label}</StatusBadge>
                    </label>
                    {line.checked && (
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Số tiền thu ${d.feeName} kỳ ${monthLabel(d.month)}`}
                        value={line.amount ? Number(line.amount.replace(/\D/g, '')).toLocaleString('vi-VN') : ''}
                        onChange={(e) => setLine(d.id, { amount: e.target.value.replace(/\D/g, '').slice(0, 15) })}
                        className={cn(INPUT_CLASS, 'mt-[8px] w-full text-right tabular-nums')}
                      />
                    )}
                  </li>
                )
              })}
            </ul>

            <label className={LABEL_CLASS}>
              Người nộp tiền
              <input type="text" value={payerName} maxLength={100} onChange={(e) => setPayerName(e.target.value)} className={INPUT_CLASS} />
              <span className={HINT_CLASS}>Chủ hộ hoặc người được ủy quyền.</span>
            </label>
            <label className={LABEL_CLASS}>
              Ghi chú
              <input type="text" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className={INPUT_CLASS} />
            </label>

            <div className="flex items-center justify-between border-t border-[var(--line-divider)] pt-[12px] text-[15px]">
              <span className="text-[var(--text-secondary-strong)]">Tổng thu</span>
              <b className="tabular-nums">{formatMoney(total)}</b>
            </div>
          </>
        )}
        <FormError message={error ?? (dues.length > 0 ? problem : null)} />
      </div>
      <DrawerFooter
        onCancel={onBack}
        primaryLabel={saving ? 'Đang lưu…' : `Thu ${formatMoney(total)}`}
        onPrimary={handleSave}
        disabled={dues.length === 0 || !!problem || saving}
      />
    </>
  )
}

/* ---------- Chi tiết phiếu thu: in (US20), hủy (US22) ---------- */

export const ReceiptDetailDrawer: React.FC<{
  receiptId: number
  canWrite: boolean
  onClose: () => void
  onChanged: () => void
}> = ({ receiptId, canWrite, onClose, onChanged }) => {
  const [version, setVersion] = useState(0)
  const { data: r, error: loadError } = useReceipt(receiptId, version)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const { saving, error, submit } = useSubmit()

  const print = () => {
    window.open(billingApi.printUrl(receiptId), '_blank', 'noopener')
    // Số lần in tăng ở máy chủ; tải lại để hiện đúng "Bản sao" lần sau
    window.setTimeout(() => setVersion((v) => v + 1), 1500)
  }

  const handleCancel = () =>
    submit(async () => {
      await billingApi.cancelReceipt(receiptId, reason.trim())
      setCancelOpen(false)
      setVersion((v) => v + 1)
      onChanged()
    }, 'Không hủy được phiếu thu.')

  const cancelled = r?.status === 'DA_HUY'
  const rows = r
    ? [
        { k: 'Ngày thu', v: dateTimeDisplay(r.paidAt) },
        { k: 'Căn hộ', v: r.apartmentCode ?? '' },
        { k: 'Người nộp', v: r.payerName ?? '' },
        { k: 'Người thu', v: r.collectedByName ?? '' },
        { k: 'Số lần in', v: r.printCount ? `${r.printCount} (lần sau là bản sao)` : 'Chưa in' },
        ...(r.note ? [{ k: 'Ghi chú', v: r.note }] : []),
      ]
    : []

  return (
    <DrawerShell kicker="Phiếu thu" title={r?.receiptNumber ?? '…'} onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        {!r ? (
          <p className="m-0 text-center text-[14px] text-[var(--text-secondary)]">{loadError ?? 'Đang tải…'}</p>
        ) : (
          <>
            <StatusBadge tone={cancelled ? 'neutral' : 'success'}>{cancelled ? 'Đã hủy' : 'Hợp lệ'}</StatusBadge>
            <dl className="m-0 grid grid-cols-[110px_1fr] gap-x-[12px] gap-y-[8px] text-[14px]">
              {rows.map((row) => (
                <React.Fragment key={row.k}>
                  <dt className="text-[var(--text-secondary)]">{row.k}</dt>
                  <dd className="m-0 text-[var(--text-primary)]">{row.v}</dd>
                </React.Fragment>
              ))}
            </dl>

            <div>
              <h3 className={cn(SECTION_TITLE, 'mb-[8px]')}>Các khoản</h3>
              <ul className="m-0 list-none divide-y divide-[var(--line-row)] p-0 text-[14px]">
                {r.items.map((it) => (
                  <li key={`${it.dueId}`} className="flex justify-between gap-[12px] py-[8px]">
                    <span>
                      {it.feeName} · kỳ {it.month ? monthLabel(it.month) : ''}
                    </span>
                    <span className="tabular-nums">{formatMoney(it.amount ?? 0)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex justify-between border-t border-[var(--line-divider)] pt-[10px] text-[15px]">
                <b>Tổng cộng</b>
                <b className={cn('tabular-nums', cancelled && 'text-[var(--text-muted)] line-through')}>{formatMoney(r.totalAmount)}</b>
              </div>
              <p className={cn(HINT_CLASS, 'm-0 mt-[4px] italic')}>{r.amountInWords}</p>
            </div>

            {cancelled && (
              <p className="m-0 rounded-[10px] bg-[var(--bg-segmented)] px-[12px] py-[10px] text-[13px]">
                <b className="font-semibold">Lý do hủy:</b> {r.cancellationReason}
                {r.cancelledAt && <span className="block text-[var(--text-secondary)]">Hủy lúc {dateTimeDisplay(r.cancelledAt)}</span>}
              </p>
            )}

            {cancelOpen && !cancelled && (
              <label className={LABEL_CLASS}>
                Lý do hủy
                <textarea
                  value={reason}
                  maxLength={1000}
                  rows={3}
                  onChange={(e) => setReason(e.target.value)}
                  className={cn(INPUT_CLASS, 'h-auto py-[8px]')}
                />
                <span className={HINT_CLASS}>Phiếu không bị xóa; số tiền được hoàn lại vào các khoản phải nộp.</span>
              </label>
            )}
            <FormError message={error} />
          </>
        )}
      </div>

      {r && (
        <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
          {cancelOpen ? (
            <>
              <button type="button" onClick={() => setCancelOpen(false)} className={SECONDARY_BUTTON}>
                Thôi
              </button>
              <button
                type="button"
                disabled={!reason.trim() || saving}
                onClick={handleCancel}
                className="h-[42px] flex-1 rounded-[10px] border-0 bg-[var(--danger-text)] text-[15px] font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Đang hủy…' : 'Xác nhận hủy phiếu'}
              </button>
            </>
          ) : (
            <>
              {canWrite && !cancelled && (
                <button type="button" onClick={() => setCancelOpen(true)} className={SECONDARY_BUTTON}>
                  Hủy phiếu
                </button>
              )}
              <button
                type="button"
                onClick={print}
                className="h-[42px] flex-1 rounded-[10px] border-0 bg-[var(--primary)] text-[15px] font-semibold text-white hover:bg-[var(--primary-hover)]"
              >
                {(r.printCount ?? 0) > 0 ? 'In bản sao' : 'In phiếu'}
              </button>
            </>
          )}
        </div>
      )}
    </DrawerShell>
  )
}

const SECONDARY_BUTTON =
  'h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]'
