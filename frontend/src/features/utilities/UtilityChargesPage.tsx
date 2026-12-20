import React, { useDeferredValue, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type {
  UtilityChargeListResponse,
  UtilityChargesRequest,
  UtilityChargesResponse,
  UtilityDueDateRequest,
  UtilityDueDateResponse,
} from '@shared'
import { PageHeader, SearchInput, SectionNotice } from '../../components/BlueMoonUI'
import { LiveOnlyNotice, Pager } from '../../components/ListUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { api } from '../../lib/client'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { useAuth } from '../auth/useAuth'
import { formatMoney } from '../bluemoon/format'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { useLoadable } from '../households/householdsApi'
import { currentMonth, DUE_STATUS_META, monthLabel } from '../receipts/receiptsApi'

const PAGE_SIZE = 50
/** Backend nhận tối đa 500 hộ mỗi lần lưu. */
const MAX_ITEMS = 500
const TH = 'px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]'
const TD = 'border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]'

const utilitiesApi = {
  list: (params: { month: string; apartmentCode?: string; page: number; pageSize: number }) =>
    api.get<UtilityChargeListResponse>('/utility-charges', { params }).then((r) => r.data),
  save: (body: UtilityChargesRequest) =>
    api.post<UtilityChargesResponse>('/utility-charges', body).then((r) => r.data),
  changeDueDate: (body: UtilityDueDateRequest) =>
    api.patch<UtilityDueDateResponse>('/utility-charges/due-date', body).then((r) => r.data),
}

interface Edit {
  householdId: number
  feeId: number
  amount: number
}
const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const cellKey = (householdId: number, feeId: number) => `${householdId}:${feeId}`

/** Thu hộ điện, nước, internet (US30): Kế toán nhập; Admin và Trưởng BQT chỉ xem. */
export const UtilityChargesPage: React.FC = () => {
  const { user } = useAuth()
  const { flash, liveMode } = useBlueMoon()
  const navigate = useNavigate()
  const canWrite = user?.role === 'KE_TOAN'

  const [month, setMonth] = useState(currentMonth)
  const [dueDate, setDueDate] = useState('')
  // Khoản sẽ đổi hạn nộp; '' là mọi khoản.
  const [dueDateFeeId, setDueDateFeeId] = useState('')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [page, setPage] = useState(1)
  // Các ô đã sửa, chưa lưu; giữ nguyên khi chuyển trang hoặc tìm kiếm.
  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [saving, setSaving] = useState(false)

  const params = { month, apartmentCode: deferredQuery.trim() || undefined, page, pageSize: PAGE_SIZE }
  const list = useLoadable(liveMode ? `utilities-${JSON.stringify(params)}` : null, () => utilitiesApi.list(params))
  // Đang tải tháng khác thì không hiện số liệu của tháng cũ.
  const data = list.data?.month === month ? list.data : null
  const fees = data?.fees ?? []
  const editCount = Object.keys(edits).length

  const changeCell = (householdId: number, feeId: number, saved: number | null, text: string) => {
    const amount = Number(text.replace(/\D/g, '').slice(0, 12))
    setEdits((prev) => {
      const next = { ...prev }
      // Trở về đúng số đã lưu (hoặc để trống ô chưa nhập) thì không còn gì để lưu.
      if (amount === (saved ?? 0)) delete next[cellKey(householdId, feeId)]
      else next[cellKey(householdId, feeId)] = { householdId, feeId, amount }
      return next
    })
  }

  const save = async () => {
    setSaving(true)
    const all = Object.values(edits)
    let saved = 0
    try {
      for (const feeId of new Set(all.map((e) => e.feeId))) {
        const items = all.filter((e) => e.feeId === feeId)
        for (let i = 0; i < items.length; i += MAX_ITEMS) {
          const part = items.slice(i, i + MAX_ITEMS)
          await utilitiesApi.save({
            month,
            feeId,
            ...(dueDate ? { dueDate } : {}),
            items: part.map(({ householdId, amount }) => ({ householdId, amount })),
          })
          saved += part.length
          // Bỏ phần đã lưu, để nếu lỗi ở khoản sau thì chỉ còn lại ô chưa lưu.
          setEdits((prev) => {
            const next = { ...prev }
            for (const e of part) delete next[cellKey(e.householdId, e.feeId)]
            return next
          })
        }
      }
      flash(`Đã lưu ${saved} ô cho kỳ ${monthLabel(month)}`)
    } catch (err) {
      const reason = apiErrorMessage(err, 'Không lưu được.')
      flash(saved ? `Đã lưu ${saved} ô, các ô còn lại bị lỗi: ${reason}` : reason)
    }
    await list.reload()
    setSaving(false)
  }

  const changeDueDate = async () => {
    setSaving(true)
    try {
      const { updatedCount } = await utilitiesApi.changeDueDate({
        month,
        dueDate,
        ...(dueDateFeeId ? { feeId: Number(dueDateFeeId) } : {}),
      })
      flash(
        updatedCount
          ? `Đã đổi hạn nộp ${updatedCount} khoản kỳ ${monthLabel(month)}`
          : `Không có khoản chưa nộp đủ nào cần đổi hạn ở kỳ ${monthLabel(month)}`,
      )
    } catch (err) {
      flash(apiErrorMessage(err, 'Không đổi được hạn nộp.'))
    }
    await list.reload()
    setSaving(false)
  }

  if (!liveMode) return <LiveOnlyNotice />

  return (
    <>
      <PageHeader
        title="Điện, nước, internet"
        subtitle={canWrite ? 'Nhập số tiền thu hộ từng căn theo kỳ' : 'Số tiền thu hộ từng căn theo kỳ · chỉ xem'}
        actions={
          canWrite
            ? [
                ...(editCount ? [{ label: 'Bỏ thay đổi', onClick: () => setEdits({}), disabled: saving }] : []),
                {
                  label: saving ? 'Đang lưu…' : editCount ? `Lưu ${editCount} ô` : 'Lưu',
                  primary: true,
                  onClick: () => void save(),
                  disabled: !editCount || saving,
                },
              ]
            : []
        }
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <div className="flex flex-wrap items-center gap-x-[16px] gap-y-[8px] text-[13px] text-[var(--text-secondary-strong)]">
            <label className="flex items-center gap-[8px]">
              Kỳ
              <input
                type="month"
                value={month}
                disabled={editCount > 0 || saving}
                title={editCount > 0 ? 'Lưu hoặc bỏ thay đổi trước khi đổi kỳ' : undefined}
                onChange={(e) => {
                  if (!e.target.value) return
                  setMonth(e.target.value)
                  setDueDate('')
                  setDueDateFeeId('')
                  setPage(1)
                }}
                className={cn(INPUT_CLASS, 'h-[34px] disabled:opacity-60')}
              />
            </label>
            {canWrite && (
              <>
                <label className="flex items-center gap-[8px]">
                  Hạn nộp
                  <input
                    type="date"
                    value={dueDate}
                    min={`${month}-01`}
                    disabled={saving}
                    onChange={(e) => setDueDate(e.target.value)}
                    className={cn(INPUT_CLASS, 'h-[34px]')}
                  />
                </label>
                {editCount > 0 ? (
                  dueDate && <span>áp dụng cho {editCount} ô sắp lưu</span>
                ) : (
                  <span className="flex items-center gap-[8px]">
                    <select
                      aria-label="Khoản đổi hạn nộp"
                      value={dueDateFeeId}
                      disabled={saving}
                      onChange={(e) => setDueDateFeeId(e.target.value)}
                      className={cn(INPUT_CLASS, 'h-[34px]')}
                    >
                      <option value="">Mọi khoản</option>
                      {fees.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!dueDate || saving || fees.length === 0}
                      title={dueDate ? undefined : 'Chọn hạn nộp trước'}
                      onClick={() => void changeDueDate()}
                      className="h-[34px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] text-[13px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Đổi hạn nộp
                    </button>
                  </span>
                )}
              </>
            )}
          </div>
          <SearchInput
            ariaLabel="Tìm căn"
            value={query}
            onChange={(v) => {
              setQuery(v)
              setPage(1)
            }}
            placeholder="Tìm mã căn…"
          />
        </div>

        {data && fees.length === 0 ? (
          <div className="flex flex-col items-center gap-[12px] px-[20px] py-[32px] text-center text-[14px] text-[var(--text-secondary)]">
            Chưa có khoản thu nào tính theo cách nhập tay.
            {canWrite && (
              <button
                type="button"
                onClick={() => navigate('/fees')}
                className="border-0 bg-transparent p-0 text-[14px] font-semibold text-[var(--primary-text)] hover:underline"
              >
                Tạo ở trang Khoản thu
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse" aria-busy={list.loading}>
                <thead>
                  <tr className="bg-[var(--bg-table-header)]">
                    <th scope="col" className={`h-[36px] text-left ${TH}`}>Căn</th>
                    <th scope="col" className={`text-left ${TH}`}>Chủ hộ</th>
                    {fees.map((f) => (
                      <th key={f.id} scope="col" className={`text-right ${TH}`}>
                        {f.name}
                        {!f.active && ' (đã ngừng)'}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data?.items.map((row) => (
                    <tr key={row.householdId}>
                      <td className={`h-[54px] font-mono-code font-semibold ${TD}`}>{row.apartmentCode}</td>
                      <td className={TD}>{row.headOfHouseholdName || '—'}</td>
                      {row.charges.map((c, i) => {
                        const fee = fees[i]
                        const edit = edits[cellKey(row.householdId, c.feeId)]
                        const value = edit ? edit.amount : c.amount
                        const editable = canWrite && fee.active && !c.locked
                        return (
                          <td key={c.feeId} className={`py-[6px] text-right ${TD}`}>
                            {editable ? (
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={`${fee.name} căn ${row.apartmentCode}`}
                                value={value === null || (edit && value === 0) ? '' : value.toLocaleString('vi-VN')}
                                placeholder={edit ? '0' : '—'}
                                disabled={saving}
                                onChange={(e) => changeCell(row.householdId, c.feeId, c.amount, e.target.value)}
                                className={cn(
                                  INPUT_CLASS,
                                  'h-[34px] w-[140px] text-right tabular-nums',
                                  edit && 'border-[var(--primary)]',
                                )}
                              />
                            ) : (
                              <span className="tabular-nums">{c.amount === null ? '—' : formatMoney(c.amount)}</span>
                            )}
                            {c.status && !edit && (c.status !== 'CHUA_NOP' || c.dueDate) && (
                              <span className="block text-[12px] text-[var(--text-secondary)]">
                                {[
                                  c.status !== 'CHUA_NOP' && DUE_STATUS_META[c.status].label,
                                  c.status !== 'DA_NOP' && c.dueDate && `hạn ${shortDate(c.dueDate)}`,
                                  c.locked && 'đã khóa',
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <SectionNotice
              state={{ loading: list.loading && !data, error: list.error, forbidden: false }}
              empty={data?.items.length === 0}
              emptyText="Không có hộ nào."
            />
            <Pager page={page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onChange={setPage} />
          </>
        )}
      </section>
      {canWrite && (
        <p className="m-0 text-[13px] text-[var(--text-secondary)]">
          Hộ đã nộp tiền thì ô bị khóa; muốn sửa phải hủy phiếu thu trước. Hộ không dùng dịch vụ thì để trống;
          xóa trắng ô đã nhập là bỏ khoản đó khỏi kỳ. Đổi hạn nộp chỉ áp dụng cho khoản chưa nộp đủ.
        </p>
      )}
    </>
  )
}
