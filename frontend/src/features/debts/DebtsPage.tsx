import React, { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { BILLING_MONTHS } from '../bluemoon/seed'
import { formatMoney, formatShortTrieu } from '../bluemoon/format'
import { KpiStrip, PageHeader, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'
import { LiveDebtsPage } from './LiveDebtsPage'

type DebtFilter = 'all' | 'old' | 'cur'

/** Đăng nhập thật dùng API /api/debts; chế độ demo dùng dữ liệu mẫu. */
export const DebtsPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  return liveMode ? <LiveDebtsPage /> : <DemoDebtsPage />
}

const DemoDebtsPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const initialFilter = searchParams.get('filter')
  const [filter, setFilter] = useState<DebtFilter>(() =>
    initialFilter === 'old' || initialFilter === 'cur' ? initialFilter : 'all',
  )

  const {
    households,
    dueCurrentPeriod,
    paidCurrentPeriod,
    countPartial,
    countUnpaid,
    overdueHouseholds,
    overdueSum,
    totalDebtAll,
    overdue3PlusHouseholds,
    overdue3PlusSum,
    openCollectDrawer,
    flash,
  } = useBlueMoon()

  const filterPredicates = useMemo<Record<DebtFilter, (h: (typeof households)[number]) => boolean>>(
    () => ({
      all: (h) => h.totalDebt > 0,
      old: (h) => h.overdueRemain > 0,
      cur: (h) => h.currentPeriodRemain > 0 && h.overdueRemain === 0,
    }),
    [],
  )

  const debtRows = useMemo(
    () =>
      households
        .filter(filterPredicates[filter])
        .slice()
        .sort((a, b) => b.overduePeriodCount - a.overduePeriodCount || b.totalDebt - a.totalDebt),
    [filter, filterPredicates, households],
  )

  const agingSegments = useMemo(() => {
    const defs = [
      { label: '1 kỳ', colorVar: 'var(--aging-1)', match: (h: (typeof households)[number]) => h.overduePeriodCount === 1 },
      { label: '2 kỳ', colorVar: 'var(--aging-2)', match: (h: (typeof households)[number]) => h.overduePeriodCount === 2 },
      { label: 'Từ 3 kỳ', colorVar: 'var(--aging-3)', match: (h: (typeof households)[number]) => h.overduePeriodCount >= 3 },
    ]
    return defs.map((d) => {
      const amount = overdueHouseholds.filter(d.match).reduce((sum, h) => sum + h.overdueRemain, 0)
      return {
        label: `${d.label} · ${formatShortTrieu(amount)}`,
        width: `${overdueSum > 0 ? (amount / overdueSum) * 100 : 0}%`,
        colorVar: d.colorVar,
      }
    })
  }, [overdueHouseholds, overdueSum])

  const allDebtCount = households.filter(filterPredicates.all).length

  return (
    <>
      <PageHeader
        title="Công nợ"
        subtitle={`${allDebtCount} căn còn nợ`}
        actions={[
          {
            label: 'Xuất danh sách',
            onClick: () => flash('Đã tạo tệp cong-no-16-11-2026.xlsx'),
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Tổng còn nợ',
            value: formatShortTrieu(totalDebtAll),
            sub: 'kỳ này + quá hạn',
            icon: Wallet,
            tone: 'primary',
            valueTone: 'danger',
          },
          {
            label: 'Nợ quá hạn',
            value: formatShortTrieu(overdueSum),
            sub: `${overdueHouseholds.length} căn`,
            icon: CircleCheck,
            tone: 'success',
            valueTone: 'danger',
          },
          {
            label: 'Nợ từ 3 kỳ',
            value: formatShortTrieu(overdue3PlusSum),
            sub: `${overdue3PlusHouseholds.length} căn · cần xử lý`,
            icon: Clock,
            tone: 'warning',
          },
          {
            label: 'Còn kỳ này',
            value: formatShortTrieu(dueCurrentPeriod - paidCurrentPeriod),
            sub: `${countPartial + countUnpaid} căn`,
            icon: TriangleAlert,
            tone: 'danger',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Lọc"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'Tất cả', count: allDebtCount },
              { value: 'old', label: 'Quá hạn', count: overdueHouseholds.length },
              { value: 'cur', label: 'Chỉ kỳ này', count: households.filter(filterPredicates.cur).length },
            ]}
          />

          <div className="flex flex-wrap items-center gap-[10px] text-[12px] text-[var(--text-secondary-strong)]">
            <span>Tuổi nợ</span>
            <div className="flex h-[8px] w-[180px] gap-[2px] overflow-hidden rounded-full">
              {agingSegments.map((s) => (
                <span
                  key={s.label}
                  title={s.label}
                  style={{ width: s.width, backgroundColor: s.colorVar }}
                />
              ))}
            </div>
            {agingSegments.map((s) => (
              <span key={s.label} className="flex items-center gap-[5px]">
                <span
                  className="h-[8px] w-[8px] rounded-full"
                  style={{ backgroundColor: s.colorVar }}
                />
                {s.label}
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Công nợ theo căn" className="min-w-[860px]">
            <div
              role="row"
              className="grid h-[36px] grid-cols-[76px_minmax(150px,1.3fr)_82px_94px_112px_112px_122px_84px] items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]"
            >
              <span>Căn</span>
              <span>Chủ hộ</span>
              <span>Số kỳ nợ</span>
              <span>Nợ từ kỳ</span>
              <span className="text-right">Kỳ này</span>
              <span className="text-right">Kỳ trước</span>
              <span className="text-right">Tổng</span>
              <span />
            </div>

            {debtRows.map((d) => {
              const periodTotalCount = d.overduePeriodCount + (d.currentPeriodRemain > 0 ? 1 : 0)
              const periodTone =
                d.overduePeriodCount >= 3
                  ? 'danger'
                  : d.overduePeriodCount >= 1
                    ? 'warning'
                    : 'neutral'
              const fromPeriod =
                d.oldestOverdueMonthIndex !== null
                  ? `${BILLING_MONTHS[d.oldestOverdueMonthIndex]}/2026`
                  : '11/2026'

              return (
                <div
                  key={d.apartmentCode}
                  role="row"
                  className="grid h-[46px] grid-cols-[76px_minmax(150px,1.3fr)_82px_94px_112px_112px_122px_84px] items-center gap-[12px] border-b border-[var(--line-row)] px-[16px] text-[14px]"
                >
                  <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                    {d.apartmentCode}
                  </b>
                  <span className="truncate text-[var(--text-primary)]">
                    {d.headOfHouseholdName}
                  </span>
                  <span>
                    <StatusBadge tone={periodTone}>{periodTotalCount} kỳ</StatusBadge>
                  </span>
                  <span className="text-[13px] text-[var(--text-secondary-strong)]">
                    {fromPeriod}
                  </span>
                  <span className="text-right text-[var(--text-primary)] tabular-nums">
                    {d.currentPeriodRemain > 0 ? formatMoney(d.currentPeriodRemain) : '—'}
                  </span>
                  <span
                    className={cn(
                      'text-right tabular-nums',
                      d.overdueRemain > 0 ? 'text-[var(--danger-text)]' : 'text-[var(--text-muted)]',
                    )}
                  >
                    {d.overdueRemain > 0 ? formatMoney(d.overdueRemain) : '—'}
                  </span>
                  <span className="text-right font-semibold text-[var(--danger-text)] tabular-nums">
                    {formatMoney(d.totalDebt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openCollectDrawer(d.apartmentCode)}
                    className="h-[30px] rounded-[8px] border border-[var(--primary-border)] bg-[var(--bg-surface)] text-[12px] font-semibold text-[var(--primary-text)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
                  >
                    Thu tiền
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </>
  )
}
