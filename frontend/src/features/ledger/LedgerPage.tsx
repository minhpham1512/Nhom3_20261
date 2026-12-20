import React, { useMemo, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney, formatShortTrieu, normalizeSearchText } from '../bluemoon/format'
import { KpiStrip, PageHeader, SearchInput, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'

type LedgerFilter = 'all' | 'unpaid' | 'C' | 'T' | 'old'
type SortKey = 'apt' | 'debt'

/** Sổ thu chỉ có dữ liệu mẫu: khi đăng nhập thật chuyển sang trang Công nợ (dữ liệu từ API). */
export const LedgerPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  return liveMode ? <Navigate to="/debts" replace /> : <DemoLedgerPage />
}

const DemoLedgerPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const initialFilter = searchParams.get('filter')
  const [filter, setFilter] = useState<LedgerFilter>(() =>
    initialFilter === 'unpaid' || initialFilter === 'C' || initialFilter === 'T' || initialFilter === 'old'
      ? initialFilter
      : 'all',
  )
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'apt', dir: 1 })

  const {
    households,
    totalAreaM2,
    dueCurrentPeriod,
    paidCurrentPeriod,
    countPaidFull,
    countPartial,
    countUnpaid,
    drawer,
    openCollectDrawer,
  } = useBlueMoon()

  const firstDebtHousehold = useMemo(
    () => households.find((h) => h.k11ComputedStatus !== 'D') ?? households[0],
    [households],
  )

  const partialTotal = useMemo(
    () =>
      households
        .filter((h) => h.k11ComputedStatus === 'T')
        .reduce((sum, h) => sum + h.currentPeriodRemain, 0),
    [households],
  )

  const unpaidTotal = useMemo(
    () =>
      households
        .filter((h) => h.k11ComputedStatus === 'C')
        .reduce((sum, h) => sum + h.currentPeriodRemain, 0),
    [households],
  )

  const filterPredicates = useMemo<Record<LedgerFilter, (h: (typeof households)[number]) => boolean>>(
    () => ({
      all: () => true,
      unpaid: (h) => h.k11ComputedStatus !== 'D',
      C: (h) => h.k11ComputedStatus === 'C',
      T: (h) => h.k11ComputedStatus === 'T',
      old: (h) => h.overdueRemain > 0,
    }),
    [],
  )

  const filteredRows = useMemo(() => {
    const qNorm = normalizeSearchText(query)
    const list = households.filter(
      (h) =>
        filterPredicates[filter](h) &&
        (!qNorm || normalizeSearchText(`${h.apartmentCode} ${h.headOfHouseholdName}`).includes(qNorm)),
    )
    return list.slice().sort((a, b) =>
      sort.key === 'apt'
        ? sort.dir * a.apartmentCode.localeCompare(b.apartmentCode)
        : sort.dir * (a.totalDebt - b.totalDebt),
    )
  }, [filter, filterPredicates, households, query, sort])

  const toggleSort = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 1 ? -1 : 1 }
        : { key, dir: key === 'apt' ? 1 : -1 },
    )
  }

  const arrowFor = (key: SortKey) => (sort.key === key ? (sort.dir > 0 ? '↑' : '↓') : '')

  return (
    <>
      <PageHeader
        title="Sổ thu"
        subtitle="Kỳ 11/2026 · 12.000 đ/m²"
        actions={[
          {
            label: 'Thu tiền',
            primary: true,
            onClick: () => {
              if (firstDebtHousehold) openCollectDrawer(firstDebtHousehold.apartmentCode)
            },
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Phải thu kỳ 11',
            value: formatShortTrieu(dueCurrentPeriod),
            sub: `96 căn · ${totalAreaM2.toLocaleString('vi-VN')} m²`,
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Đã thu',
            value: formatShortTrieu(paidCurrentPeriod),
            sub: `${Math.round((paidCurrentPeriod / dueCurrentPeriod) * 100)}% · ${countPaidFull} căn nộp đủ`,
            icon: CircleCheck,
            tone: 'success',
            subTone: 'success',
          },
          {
            label: 'Nộp thiếu',
            value: `${countPartial} căn`,
            sub: `${formatShortTrieu(partialTotal)} còn thiếu`,
            icon: Clock,
            tone: 'warning',
            valueTone: countPartial > 0 ? 'warning' : 'default',
          },
          {
            label: 'Chưa nộp',
            value: `${countUnpaid} căn`,
            sub: formatShortTrieu(unpaidTotal),
            icon: TriangleAlert,
            tone: 'danger',
            valueTone: countUnpaid > 0 ? 'danger' : 'default',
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
              { value: 'all', label: 'Tất cả', count: households.length },
              { value: 'unpaid', label: 'Chưa nộp đủ', count: households.filter(filterPredicates.unpaid).length },
              { value: 'C', label: 'Chưa nộp', count: households.filter(filterPredicates.C).length },
              { value: 'T', label: 'Nộp thiếu', count: households.filter(filterPredicates.T).length },
              { value: 'old', label: 'Có nợ cũ', count: households.filter(filterPredicates.old).length },
            ]}
          />

          <SearchInput
            ariaLabel="Tìm căn hoặc chủ hộ"
            value={query}
            onChange={setQuery}
            placeholder="Tìm căn, chủ hộ…"
          />
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Sổ thu kỳ 11/2026" className="min-w-[840px]">
            <div
              role="row"
              className="grid h-[36px] grid-cols-[76px_minmax(150px,1.4fr)_76px_104px_116px_116px_124px_16px] items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]"
            >
              <button
                type="button"
                role="columnheader"
                onClick={() => toggleSort('apt')}
                className="border-0 bg-transparent p-0 text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
              >
                Căn {arrowFor('apt')}
              </button>
              <span role="columnheader">Chủ hộ</span>
              <span role="columnheader" className="text-right">
                Diện tích
              </span>
              <span role="columnheader">Kỳ 11/2026</span>
              <span role="columnheader" className="text-right">
                Còn kỳ này
              </span>
              <span role="columnheader" className="text-right">
                Nợ kỳ trước
              </span>
              <button
                type="button"
                role="columnheader"
                onClick={() => toggleSort('debt')}
                className="border-0 bg-transparent p-0 text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
              >
                Tổng còn nợ {arrowFor('debt')}
              </button>
              <span />
            </div>

            {filteredRows.map((h) => {
              const isSelected =
                drawer?.type === 'collect' && drawer.apartmentCode === h.apartmentCode
              const badge =
                h.k11ComputedStatus === 'D'
                  ? { tone: 'success' as const, label: 'Nộp đủ' }
                  : h.k11ComputedStatus === 'T'
                    ? { tone: 'warning' as const, label: 'Nộp thiếu' }
                    : { tone: 'danger' as const, label: 'Chưa nộp' }
              return (
                <button
                  key={h.apartmentCode}
                  type="button"
                  role="row"
                  onClick={() => openCollectDrawer(h.apartmentCode)}
                  className={cn(
                    'grid h-[46px] w-full grid-cols-[76px_minmax(150px,1.4fr)_76px_104px_116px_116px_124px_16px] items-center gap-[12px] border-0 border-b border-[var(--line-row)] px-[16px] text-left text-[14px] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]',
                    isSelected ? 'bg-[var(--bg-surface-subtle)]' : 'bg-[var(--bg-surface)]',
                  )}
                >
                  <b role="cell" className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                    {h.apartmentCode}
                  </b>
                  <span role="cell" className="truncate text-[var(--text-primary)]">
                    {h.headOfHouseholdName}
                  </span>
                  <span role="cell" className="text-right text-[var(--text-secondary-strong)] tabular-nums">
                    {h.areaM2} m²
                  </span>
                  <span role="cell">
                    <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                  </span>
                  <span role="cell" className="text-right text-[var(--text-primary)] tabular-nums">
                    {h.currentPeriodRemain > 0 ? formatMoney(h.currentPeriodRemain) : '—'}
                  </span>
                  <span
                    role="cell"
                    className={cn(
                      'text-right tabular-nums',
                      h.overdueRemain > 0 ? 'text-[var(--danger-text)]' : 'text-[var(--text-muted)]',
                    )}
                  >
                    {h.overdueRemain > 0 ? formatMoney(h.overdueRemain) : '—'}
                  </span>
                  <span
                    role="cell"
                    className={cn(
                      'text-right font-semibold tabular-nums',
                      h.totalDebt > 0 ? 'text-[var(--text-primary)]' : 'text-[var(--success-text)]',
                    )}
                  >
                    {h.totalDebt > 0 ? formatMoney(h.totalDebt) : '0 đ'}
                  </span>
                  <ChevronRight className="h-[14px] w-[14px] text-[#A7AEBB]" />
                </button>
              )
            })}

            {filteredRows.length === 0 && (
              <p className="m-0 px-[16px] py-[32px] text-center text-[14px] text-[var(--text-secondary)]">
                Không có căn nào khớp bộ lọc.
              </p>
            )}
          </div>
        </div>

        <p className="m-0 border-t border-[var(--line-divider)] px-[16px] py-[10px] text-[12px] text-[var(--text-secondary)]">
          {filteredRows.length} căn · bấm một dòng để thu tiền
        </p>
      </section>
    </>
  )
}
