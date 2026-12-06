import React, { useDeferredValue, useState } from 'react'
import type { Contribution, ContributionCreateRequest, PageInfo } from '@shared'
import { DrawerFooter, DrawerShell, SearchInput, StatusBadge } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { api } from '../../lib/client'
import { cn } from '../../lib/cn'
import { apiErrorMessage, getApiErrorBody } from '../../lib/errors'
import { formatMoney } from '../bluemoon/format'
import type { ComputedCampaignRow } from '../bluemoon/useBlueMoon'
import { useHouseholdList, useLoadable } from '../households/householdsApi'

/** Backend trả thêm mã căn, tên đợt, số phiếu ngoài các trường của swagger. */
type LiveContribution = Contribution & { apartmentCode?: string; campaignName?: string; receiptNumber?: string }
type LiveContributionList = PageInfo & { items: LiveContribution[] }

/* ---------- Gọi API (xem doc/swagger.yaml, US19) ---------- */

const contributionsApi = {
  list: (params: { campaignId?: number; householdId?: number; page?: number; pageSize?: number }) =>
    api
      .get<LiveContributionList>('/contributions', { params })
      .then((r) => r.data),
  create: (body: ContributionCreateRequest) => api.post<LiveContribution>('/contributions', body).then((r) => r.data),
  cancel: (id: number, reason: string) =>
    api.post<LiveContribution>(`/contributions/${id}/cancel`, { reason }).then((r) => r.data),
}

const pad = (n: number) => String(n).padStart(2, '0')
const dateTime = (iso: string) => {
  const d = new Date(iso)
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const FormError: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>
      {message}
    </p>
  ) : null

/* ---------- Ghi nhận đóng góp ---------- */

export const RecordContributionDrawer: React.FC<{
  campaign: ComputedCampaignRow
  onClose: () => void
  onSaved: (c: LiveContribution) => void
}> = ({ campaign, onClose, onSaved }) => {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const households = useHouseholdList({ q: deferredQuery, status: 'DANG_O', page: 1 })
  const [household, setHousehold] = useState<{ id: number; apartmentCode: string } | null>(null)
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const closed = campaign.status === 'CLOSED'
  const [confirmAfterEnd, setConfirmAfterEnd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const value = Number(amount)
  const problem = !household
    ? 'Chọn hộ đóng góp.'
    : !value
      ? 'Nhập số tiền lớn hơn 0.'
      : closed && !confirmAfterEnd
        ? 'Đợt đã kết thúc: đánh dấu xác nhận để vẫn ghi nhận.'
        : null

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      onSaved(
        await contributionsApi.create({
          campaignId: campaign.id,
          householdId: household!.id,
          amount: value,
          confirmAfterEnd,
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      )
    } catch (err) {
      // Đợt vừa đóng trong lúc đang mở form: hiện ô xác nhận
      if (getApiErrorBody(err)?.code === 'CAMPAIGN_CLOSED_CONFIRMATION_REQUIRED') setConfirmAfterEnd(false)
      setError(apiErrorMessage(err, 'Không ghi nhận được đóng góp.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <DrawerShell kicker="Đóng góp" title={campaign.name} onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <p className={cn(HINT_CLASS, 'm-0')}>
          {campaign.fromDate} – {campaign.toDate}. Đóng góp tự nguyện: hộ không đóng góp không bị tính nợ.
        </p>

        {household ? (
          <div className="flex items-center justify-between rounded-[10px] border border-[var(--line-divider)] px-[12px] py-[10px] text-[14px]">
            <span>
              Hộ căn <b className="font-mono-code">{household.apartmentCode}</b>
            </span>
            <button
              type="button"
              onClick={() => setHousehold(null)}
              className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
            >
              Đổi hộ
            </button>
          </div>
        ) : (
          <div className="space-y-[8px]">
            <SearchInput ariaLabel="Tìm hộ" value={query} onChange={setQuery} placeholder="Mã căn, mã hộ khẩu, tên…" className="sm:w-full" />
            <ul className="m-0 max-h-[220px] list-none divide-y divide-[var(--line-row)] overflow-y-auto p-0">
              {(households.data?.items ?? []).map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => setHousehold({ id: h.id, apartmentCode: h.apartmentCode })}
                    className="w-full border-0 bg-transparent px-[4px] py-[9px] text-left text-[14px] hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <b className="font-mono-code text-[13px]">{h.apartmentCode}</b> · {h.headOfHouseholdName || '—'}
                  </button>
                </li>
              ))}
            </ul>
            {households.error && <FormError message={households.error} />}
          </div>
        )}

        <label className={LABEL_CLASS}>
          Số tiền (đ)
          <input
            type="text"
            inputMode="numeric"
            value={amount ? Number(amount).toLocaleString('vi-VN') : ''}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 15))}
            className={cn(INPUT_CLASS, 'text-right tabular-nums')}
          />
        </label>
        <label className={LABEL_CLASS}>
          Ghi chú
          <input type="text" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className={INPUT_CLASS} />
        </label>
        {closed && (
          <label className="flex items-start gap-[8px] text-[14px]">
            <input type="checkbox" checked={confirmAfterEnd} onChange={(e) => setConfirmAfterEnd(e.target.checked)} className="mt-[3px]" />
            <span>Đợt đã kết thúc ngày {campaign.toDate}. Tôi xác nhận vẫn ghi nhận khoản đóng góp này.</span>
          </label>
        )}
        <FormError message={error ?? (household && amount ? problem : null)} />
      </div>
      <DrawerFooter
        onCancel={onClose}
        primaryLabel={saving ? 'Đang lưu…' : value ? `Ghi nhận ${formatMoney(value)}` : 'Ghi nhận'}
        onPrimary={() => void handleSave()}
        disabled={!!problem || saving}
      />
    </DrawerShell>
  )
}

/* ---------- Danh sách đóng góp của đợt, hủy khoản nhập sai ---------- */

export const ContributionListDrawer: React.FC<{
  campaign: ComputedCampaignRow
  canWrite: boolean
  onClose: () => void
  onChanged: () => void
}> = ({ campaign, canWrite, onClose, onChanged }) => {
  const [version, setVersion] = useState(0)
  const list = useLoadable(`${campaign.id}-${version}`, () => contributionsApi.list({ campaignId: campaign.id, pageSize: 100 }))
  const [cancelling, setCancelling] = useState<number | null>(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCancel = async (id: number) => {
    setSaving(true)
    setError(null)
    try {
      await contributionsApi.cancel(id, reason.trim())
      setCancelling(null)
      setReason('')
      setVersion((v) => v + 1)
      onChanged()
    } catch (err) {
      setError(apiErrorMessage(err, 'Không hủy được khoản đóng góp.'))
    } finally {
      setSaving(false)
    }
  }

  const items = list.data?.items ?? []
  const valid = items.filter((c) => c.status === 'HOP_LE')

  return (
    <DrawerShell kicker="Đóng góp" title={campaign.name} onClose={onClose}>
      <div className="flex-1 space-y-[12px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <p className="m-0 text-[14px]">
          {valid.length} khoản hợp lệ · <b className="tabular-nums">{formatMoney(valid.reduce((s, c) => s + c.amount, 0))}</b>
          {list.data && list.data.total > items.length && (
            <span className={cn(HINT_CLASS, 'block')}>Đang hiện {items.length} khoản mới nhất trên tổng {list.data.total}.</span>
          )}
        </p>
        {list.data === null && <p className={HINT_CLASS}>{list.error ?? 'Đang tải…'}</p>}
        {list.data && items.length === 0 && <p className={HINT_CLASS}>Chưa có khoản đóng góp nào.</p>}
        <ul className="m-0 list-none divide-y divide-[var(--line-row)] p-0">
          {items.map((c) => {
            const cancelled = c.status === 'DA_HUY'
            return (
              <li key={c.id} className="space-y-[6px] py-[10px] text-[14px]">
                <div className="flex items-center justify-between gap-[12px]">
                  <span>
                    <b className="font-mono-code text-[13px]">{c.apartmentCode ?? `#${c.householdId}`}</b>
                    <span className="text-[12px] text-[var(--text-secondary)]"> · {dateTime(c.receivedAt)}</span>
                  </span>
                  <span className={cn('font-semibold tabular-nums', cancelled && 'text-[var(--text-muted)] line-through')}>
                    {formatMoney(c.amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-[12px] text-[12px] text-[var(--text-secondary)]">
                  <span>
                    {c.receiptNumber} · {c.receivedByName}
                    {c.note ? ` · ${c.note}` : ''}
                  </span>
                  {cancelled ? (
                    <StatusBadge tone="neutral">Đã hủy</StatusBadge>
                  ) : (
                    canWrite &&
                    cancelling !== c.id && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelling(c.id)
                          setReason('')
                          setError(null)
                        }}
                        className="border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--danger-text)] hover:underline"
                      >
                        Hủy
                      </button>
                    )
                  )}
                </div>
                {cancelled && c.cancellationReason && <p className={cn(HINT_CLASS, 'm-0')}>Lý do hủy: {c.cancellationReason}</p>}
                {cancelling === c.id && (
                  <div className="flex gap-[8px]">
                    <input
                      type="text"
                      aria-label="Lý do hủy"
                      placeholder="Lý do hủy (bắt buộc)"
                      value={reason}
                      maxLength={1000}
                      onChange={(e) => setReason(e.target.value)}
                      className={cn(INPUT_CLASS, 'h-[34px] flex-1')}
                    />
                    <button
                      type="button"
                      disabled={!reason.trim() || saving}
                      onClick={() => void handleCancel(c.id)}
                      className="h-[34px] rounded-[8px] border-0 bg-[var(--danger-text)] px-[10px] text-[13px] font-semibold text-white disabled:opacity-50"
                    >
                      Xác nhận
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancelling(null)}
                      className="h-[34px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[10px] text-[13px]"
                    >
                      Thôi
                    </button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        <FormError message={error} />
      </div>
    </DrawerShell>
  )
}
