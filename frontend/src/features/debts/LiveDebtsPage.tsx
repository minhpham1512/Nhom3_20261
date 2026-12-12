import React, { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarRange, ChevronDown, ChevronRight, House, ListChecks, Wallet } from 'lucide-react'
import type { HouseholdDebt } from '@shared'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney, formatShortTrieu } from '../bluemoon/format'
import { KpiStrip, PageHeader, SectionNotice, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { CollectDrawer } from '../receipts/ReceiptDrawers'
import { currentMonth, monthLabel, previousMonth, useDebtList, type DebtPeriod } from '../receipts/receiptsApi'

type PeriodMode = DebtPeriod['mode']

const PAGE_SIZE = 20
const GRID = 'grid-cols-[28px_90px_minmax(150px,1fr)_90px_110px_140px_96px]'
const PAGE_BUTTON =
  'h-[32px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50'

/** Số kỳ khác nhau mà hộ còn nợ. */
const periodCount = (d: HouseholdDebt) => new Set((d.items ?? []).map((i) => i.month)).size
/** Kỳ cũ nhất còn nợ (items đã sắp kỳ cũ trước). */
const oldestMonth = (d: HouseholdDebt) => d.items?.[0]?.month

function periodLabel(period: DebtPeriod): string {
  if (period.mode === 'month') return period.month ? `kỳ ${monthLabel(period.month)}` : 'chọn kỳ'
  if (period.mode === 'range') {
    const from = period.fromMonth ? monthLabel(period.fromMonth) : '…'
    const to = period.toMonth ? monthLabel(period.toMonth) : '…'
    return `từ ${from} đến ${to}`
  }
  return 'mọi kỳ'
}

/** Trang Công nợ khi đăng nhập thật: GET /api/debts (US21). */
export const LiveDebtsPage: React.FC = () => {
  const { user } = useAuth()
  const { flash } = useBlueMoon()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const canCollect = user?.role === 'ADMIN' || user?.role === 'KE_TOAN'

  // Dashboard liên kết tới đây với ?filter=old cho "nợ quá hạn": các kỳ trước kỳ hiện tại.
  const isOverdueLink = searchParams.get('filter') === 'old'
  const [mode, setMode] = useState<PeriodMode>(isOverdueLink ? 'range' : 'all')
  const [month, setMonth] = useState(currentMonth())
  const [fromMonth, setFromMonth] = useState('')
  const [toMonth, setToMonth] = useState(isOverdueLink ? previousMonth(currentMonth()) : currentMonth())
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [collectFor, setCollectFor] = useState<HouseholdDebt | null>(null)
  // Tăng sau mỗi lần thu để bảng tải lại
  const [version, setVersion] = useState(0)

  const period: DebtPeriod =
    mode === 'month' ? { mode, month } : mode === 'range' ? { mode, fromMonth, toMonth } : { mode: 'all' }
  const rangeInvalid = mode === 'range' && fromMonth !== '' && toMonth !== '' && fromMonth > toMonth

  const list = useDebtList({ period, page, pageSize: PAGE_SIZE, version })
  const data = rangeInvalid ? null : list.data
  const rows = data?.items ?? []
  const total = data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const pageItemCount = rows.reduce((s, d) => s + (d.items?.length ?? 0), 0)
  const multiPeriodOnPage = rows.filter((d) => periodCount(d) >= 3).length
  const kpi = (value: string) => (data ? value : list.error ? '—' : '…')

  const resetPage = () => setPage(1)
  const toggle = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <>
      <PageHeader title="Công nợ" subtitle={`${data ? total : '…'} hộ còn nợ · ${periodLabel(period)}`} />

      <KpiStrip
        items={[
          {
            label: 'Tổng còn nợ',
            value: kpi(formatShortTrieu(data?.grandTotalRemaining ?? 0)),
            sub: periodLabel(period),
            icon: Wallet,
            tone: 'primary',
            valueTone: 'danger',
          },
          {
            label: 'Số hộ còn nợ',
            value: kpi(String(total)),
            sub: 'chưa nộp hoặc nộp thiếu',
            icon: House,
            tone: 'danger',
          },
          {
            label: 'Khoản còn nợ',
            value: kpi(String(pageItemCount)),
            sub: `trên trang ${page}/${pageCount}`,
            icon: ListChecks,
            tone: 'warning',
          },
          {
            label: 'Nợ từ 3 kỳ',
            value: kpi(String(multiPeriodOnPage)),
            sub: 'hộ trên trang này · cần xử lý',
            icon: CalendarRange,
            tone: 'success',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Phạm vi kỳ"
            value={mode}
            onChange={(v) => {
              setMode(v)
              resetPage()
            }}
            options={[
              { value: 'all', label: 'Mọi kỳ' },
              { value: 'month', label: 'Một kỳ' },
              { value: 'range', label: 'Khoảng kỳ' },
            ]}
          />
          <div className="flex flex-wrap items-center gap-[8px] text-[13px] text-[var(--text-secondary-strong)]">
            {mode === 'month' && (
              <input
                type="month"
                aria-label="Kỳ thu"
                value={month}
                onChange={(e) => {
                  setMonth(e.target.value)
                  resetPage()
                }}
                className={cn(INPUT_CLASS, 'h-[34px]')}
              />
            )}
            {mode === 'range' && (
              <>
                <span>Từ</span>
                <input
                  type="month"
                  aria-label="Từ kỳ"
                  value={fromMonth}
                  onChange={(e) => {
                    setFromMonth(e.target.value)
                    resetPage()
                  }}
                  className={cn(INPUT_CLASS, 'h-[34px]')}
                />
                <span>đến</span>
                <input
                  type="month"
                  aria-label="Đến kỳ"
                  value={toMonth}
                  onChange={(e) => {
                    setToMonth(e.target.value)
                    resetPage()
                  }}
                  className={cn(INPUT_CLASS, 'h-[34px]')}
                />
              </>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Công nợ theo hộ" aria-busy={list.loading} className="min-w-[860px]">
            <div
              role="row"
              className={`grid h-[36px] ${GRID} items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]`}
            >
              <span />
              <span>Căn</span>
              <span>Chủ hộ</span>
              <span>Số kỳ nợ</span>
              <span>Nợ từ kỳ</span>
              <span className="text-right">Tổng còn nợ</span>
              <span />
            </div>

            {rows.map((d) => {
              const open = expanded.has(d.householdId!)
              const periods = periodCount(d)
              const oldest = oldestMonth(d)
              return (
                <div key={d.householdId} role="rowgroup" className="border-b border-[var(--line-row)]">
                  <div role="row" className={`grid h-[46px] ${GRID} items-center gap-[12px] px-[16px] text-[14px]`}>
                    <button
                      type="button"
                      aria-label={open ? 'Thu gọn' : 'Xem từng khoản'}
                      aria-expanded={open}
                      onClick={() => toggle(d.householdId!)}
                      className="flex h-[24px] w-[24px] items-center justify-center rounded-[6px] border-0 bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)]"
                    >
                      {open ? <ChevronDown className="h-[16px] w-[16px]" /> : <ChevronRight className="h-[16px] w-[16px]" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/households/${d.householdId}`)}
                      className="border-0 bg-transparent p-0 text-left font-mono-code text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
                    >
                      {d.apartmentCode}
                    </button>
                    <span className="truncate text-[var(--text-primary)]">{d.headOfHouseholdName || '—'}</span>
                    <span>
                      <StatusBadge tone={periods >= 3 ? 'danger' : periods === 2 ? 'warning' : 'neutral'}>{periods} kỳ</StatusBadge>
                    </span>
                    <span className="text-[13px] text-[var(--text-secondary-strong)] tabular-nums">
                      {oldest ? monthLabel(oldest) : '—'}
                    </span>
                    <span className="text-right font-semibold text-[var(--danger-text)] tabular-nums">
                      {formatMoney(d.totalRemaining ?? 0)}
                    </span>
                    {canCollect ? (
                      <button
                        type="button"
                        onClick={() => setCollectFor(d)}
                        className="h-[30px] rounded-[8px] border border-[var(--primary-border)] bg-[var(--bg-surface)] text-[12px] font-semibold text-[var(--primary-text)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
                      >
                        Thu tiền
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>

                  {open && (
                    <table className="mb-[10px] ml-[56px] w-[calc(100%-72px)] border-collapse text-[13px]">
                      <thead>
                        <tr className="text-left text-[12px] text-[var(--text-secondary-strong)]">
                          <th scope="col" className="py-[4px] font-semibold">Kỳ</th>
                          <th scope="col" className="py-[4px] font-semibold">Khoản thu</th>
                          <th scope="col" className="py-[4px] text-right font-semibold">Phải nộp</th>
                          <th scope="col" className="py-[4px] text-right font-semibold">Đã nộp</th>
                          <th scope="col" className="py-[4px] text-right font-semibold">Còn nợ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(d.items ?? []).map((i) => (
                          <tr key={`${i.feeId}-${i.month}`} className="border-t border-[var(--line-row)]">
                            <td className="py-[6px] tabular-nums">{i.month ? monthLabel(i.month) : '—'}</td>
                            <td className="py-[6px]">{i.feeName}</td>
                            <td className="py-[6px] text-right tabular-nums">{formatMoney(i.amountDue ?? 0)}</td>
                            <td className="py-[6px] text-right tabular-nums">{formatMoney(i.amountPaid ?? 0)}</td>
                            <td className="py-[6px] text-right font-semibold text-[var(--danger-text)] tabular-nums">
                              {formatMoney(i.amountRemaining ?? 0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )
            })}

            {rangeInvalid ? (
              <SectionNotice state={{ loading: false, error: 'Kỳ bắt đầu không được sau kỳ kết thúc.', forbidden: false }} />
            ) : (
              <SectionNotice
                state={{ loading: list.loading && !list.data, error: list.error, forbidden: false }}
                empty={!list.loading && rows.length === 0}
                emptyText="Không có hộ nào còn nợ trong phạm vi này."
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--line-divider)] px-[16px] py-[8px] text-[12px] text-[var(--text-secondary)]">
          <span>{total} hộ</span>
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
      </section>

      {collectFor && (
        <CollectDrawer
          initialHousehold={{
            id: collectFor.householdId!,
            apartmentCode: collectFor.apartmentCode ?? '',
            headName: collectFor.headOfHouseholdName,
          }}
          onClose={() => setCollectFor(null)}
          onCreated={(r) => {
            setCollectFor(null)
            setVersion((v) => v + 1)
            flash(`Đã tạo ${r.receiptNumber} · ${formatMoney(r.totalAmount)}`)
          }}
        />
      )}
    </>
  )
}
