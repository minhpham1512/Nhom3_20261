import React, { useState } from 'react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney } from '../bluemoon/format'
import { SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { ReceiptDetailDrawer } from './ReceiptDrawers'
import { dateTimeDisplay, monthLabel, useHouseholdReceiptHistory } from './receiptsApi'

const PAGE_SIZE = 10
const TH = 'px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]'
const TD = 'border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]'
const PAGE_BUTTON =
  'h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[10px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50'

const THIS_YEAR = new Date().getFullYear()
const YEARS = [THIS_YEAR, THIS_YEAR - 1, THIS_YEAR - 2]

/**
 * Lịch sử nộp phí của hộ (US24): GET /api/households/{id}/receipts.
 * Phiếu cũ trước; phiếu đã hủy vẫn hiện với nhãn "Đã hủy" và không cộng vào tổng đã thu.
 */
export const PaymentHistorySection: React.FC<{ householdId: number; canWrite: boolean }> = ({ householdId, canWrite }) => {
  const { flash } = useBlueMoon()
  const [year, setYear] = useState<number | null>(null)
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<number | null>(null)
  const [version, setVersion] = useState(0)

  const history = useHouseholdReceiptHistory(householdId, { year, page, pageSize: PAGE_SIZE, version })
  const items = history.data?.items ?? []
  const total = history.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const validOnPage = items.filter((r) => r.status === 'HOP_LE').reduce((s, r) => s + r.totalAmount, 0)

  return (
    <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-[var(--line-divider)] px-[18px] py-[12px]">
        <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
          Lịch sử nộp phí {history.data && <span className="text-[12px] font-normal text-[var(--text-muted)]">{total}</span>}
        </h2>
        <select
          aria-label="Lọc theo năm"
          value={year ?? ''}
          onChange={(e) => {
            setYear(e.target.value ? Number(e.target.value) : null)
            setPage(1)
          }}
          className={cn(INPUT_CLASS, 'h-[32px]')}
        >
          <option value="">Mọi năm</option>
          {YEARS.map((y) => (
            <option key={y} value={y}>
              Năm {y}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse">
          <thead>
            <tr className="bg-[var(--bg-table-header)]">
              <th scope="col" className={`h-[36px] ${TH}`}>Số phiếu</th>
              <th scope="col" className={TH}>Ngày thu</th>
              <th scope="col" className={TH}>Kỳ · khoản thu</th>
              <th scope="col" className={TH}>Người thu</th>
              <th scope="col" className={`${TH} text-right`}>Số tiền</th>
              <th scope="col" className={TH}>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => {
              const cancelled = r.status === 'DA_HUY'
              return (
                <tr
                  key={r.id}
                  onClick={() => setOpenId(r.id)}
                  className={cn('cursor-pointer hover:bg-[var(--bg-surface-subtle)]', cancelled && 'opacity-70')}
                >
                  <td className={`h-[44px] font-mono-code text-[12px] font-semibold ${TD}`}>{r.receiptNumber}</td>
                  <td className={`${TD} text-[13px] tabular-nums`}>{dateTimeDisplay(r.paidAt)}</td>
                  <td className={`${TD} text-[13px]`}>
                    {r.items.map((i) => `${i.month ? monthLabel(i.month) : "—"} · ${i.feeName}`).join('; ')}
                  </td>
                  <td className={`${TD} text-[13px]`}>{r.collectedByName}</td>
                  <td
                    className={cn(
                      TD,
                      'text-right font-semibold tabular-nums',
                      cancelled && 'text-[var(--text-muted)] line-through',
                    )}
                  >
                    {formatMoney(r.totalAmount)}
                  </td>
                  <td className={TD}>
                    <StatusBadge tone={cancelled ? 'neutral' : 'success'}>{cancelled ? 'Đã hủy' : 'Hợp lệ'}</StatusBadge>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <SectionNotice
          state={{ loading: history.loading && !history.data, error: history.error, forbidden: false }}
          empty={!history.loading && items.length === 0}
          emptyText="Hộ chưa có phiếu thu nào."
        />
      </div>

      {total > 0 && (
        <div className="flex items-center justify-between border-t border-[var(--line-divider)] px-[16px] py-[8px] text-[12px] text-[var(--text-secondary)]">
          <span>
            Đã thu hợp lệ trên trang này: <b className="text-[var(--text-primary)] tabular-nums">{formatMoney(validOnPage)}</b>
          </span>
          {pageCount > 1 && (
            <div className="flex items-center gap-[8px] text-[13px]">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={PAGE_BUTTON}>
                Trước
              </button>
              <span className="tabular-nums">
                {page}/{pageCount}
              </span>
              <button type="button" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)} className={PAGE_BUTTON}>
                Sau
              </button>
            </div>
          )}
        </div>
      )}

      {openId !== null && (
        <ReceiptDetailDrawer
          receiptId={openId}
          canWrite={canWrite}
          onClose={() => setOpenId(null)}
          onChanged={() => {
            setVersion((v) => v + 1)
            flash('Đã hủy phiếu thu')
          }}
        />
      )}
    </section>
  )
}
