import React from 'react'
import { CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { BILLING_MONTHS } from '../bluemoon/seed'
import {
  formatMoney,
  formatPercent,
  formatShortNumber,
  formatShortTrieu,
  niceCeiling,
} from '../bluemoon/format'
import { KpiStrip, PageHeader } from '../../components/BlueMoonUI'

function buildLineChart(params: {
  title: string
  values: number[]
  lo?: number
  hi?: number
  formatTick: (n: number) => string
  xLabels: string[]
  latestShort: string
  vsText: string
}) {
  const lo = params.lo ?? 0
  const hi = params.hi ?? niceCeiling(Math.max(...params.values))
  const n = params.values.length
  const pt = (v: number, i: number) => [
    (i / (n - 1)) * 600,
    200 - ((v - lo) / (hi - lo || 1)) * 200,
  ]
  const path = params.values
    .map((v, i) => {
      const [x, y] = pt(v, i)
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(' ')
  const [lx, ly] = pt(params.values[n - 1], n - 1)
  const area = `${path} L${lx.toFixed(1)} 200 L0 200 Z`
  return {
    title: params.title,
    path,
    area,
    yTicks: [params.formatTick(hi), params.formatTick((hi + lo) / 2), params.formatTick(lo)],
    xLabels: params.xLabels,
    dotLeft: `${(lx / 6).toFixed(2)}%`,
    dotTop: `${(ly / 2).toFixed(2)}%`,
    latestShort: params.latestShort,
    vsText: params.vsText,
  }
}

export const ReportsPage: React.FC = () => {
  const {
    households,
    dueCurrentPeriod,
    paidCurrentPeriod,
    totalDebtAll,
    priorCollectionRates,
    fee6PeriodTotals,
    flash,
  } = useBlueMoon()

  const due6 = dueCurrentPeriod * 6
  const collected6 = due6 - totalDebtAll
  const owingCount = households.filter((h) => h.totalDebt > 0).length

  const rateSeries = [...priorCollectionRates, (paidCurrentPeriod / dueCurrentPeriod) * 100]
  const lowRateFloor = Math.max(0, Math.floor(Math.min(...rateSeries) / 10) * 10 - 10)
  const collectedSeries = BILLING_MONTHS.map((_m, mi) =>
    mi < 5 ? (dueCurrentPeriod * priorCollectionRates[mi]) / 100 : paidCurrentPeriod,
  )
  const xLabels = BILLING_MONTHS.map((m) => `${m}/26`)

  const charts = [
    buildLineChart({
      title: 'Tỷ lệ thu theo kỳ',
      values: rateSeries,
      lo: lowRateFloor,
      hi: 100,
      formatTick: formatPercent,
      xLabels,
      latestShort: formatPercent(rateSeries[5]),
      vsText: 'kỳ 11 đang thu',
    }),
    buildLineChart({
      title: 'Tiền đã thu theo kỳ',
      values: collectedSeries,
      formatTick: formatShortNumber,
      xLabels,
      latestShort: formatShortTrieu(paidCurrentPeriod),
      vsText: `kỳ 10: ${formatShortTrieu(collectedSeries[4])}`,
    }),
  ]

  return (
    <>
      <PageHeader
        title="Báo cáo"
        subtitle="Kỳ 06/2026 – 11/2026"
        actions={[
          {
            label: 'Xuất Excel',
            onClick: () => flash('Đã tạo tệp bao-cao-06-11-2026.xlsx'),
          },
          {
            label: 'Xuất PDF',
            onClick: () => flash('Đã tạo tệp bao-cao-06-11-2026.pdf'),
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Phải thu 6 kỳ',
            value: formatShortTrieu(due6),
            sub: '06/2026 – 11/2026',
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Đã thu',
            value: formatShortTrieu(collected6),
            sub: `${Math.round((collected6 / due6) * 100)}% tổng phải thu`,
            icon: CircleCheck,
            tone: 'success',
            subTone: 'success',
          },
          {
            label: 'Còn nợ',
            value: formatShortTrieu(totalDebtAll),
            sub: `${owingCount} căn`,
            icon: Clock,
            tone: 'warning',
            valueTone: 'danger',
          },
          {
            label: 'Tỷ lệ thu kỳ 10',
            value: formatPercent(priorCollectionRates[4]),
            sub: `kỳ 09: ${formatPercent(priorCollectionRates[3])}`,
            icon: TriangleAlert,
            tone: 'danger',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex h-[48px] items-center justify-between border-b border-[var(--line-divider)] px-[18px]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">Theo kỳ</h2>
          <span className="text-[12px] text-[var(--text-secondary)]">Kỳ 11 tính đến 16/11</span>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]">
          {charts.map((c) => (
            <div
              key={c.title}
              className="flex flex-col gap-[8px] border-r border-b border-[var(--line-divider)] px-[18px] pt-[16px] pb-[14px]"
            >
              <div className="flex items-baseline justify-between gap-[8px]">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {c.title}
                </span>
                <span className="text-[12px] whitespace-nowrap text-[var(--text-secondary)]">
                  <b className="text-[13px] text-[var(--text-primary)]">{c.latestShort}</b> ·{' '}
                  {c.vsText}
                </span>
              </div>

              <div className="relative h-[170px]">
                <div className="absolute inset-0 flex flex-col justify-between">
                  {c.yTicks.map((t, idx) => (
                    <div key={`${t}-${idx}`} className="flex h-[14px] items-center gap-[6px]">
                      <span className="flex-1 border-t border-[var(--line-row)]" />
                      <span className="w-[40px] text-right text-[11px] text-[var(--text-muted)]">
                        {t}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="absolute top-[7px] right-[46px] bottom-[7px] left-0">
                  <svg
                    viewBox="0 0 600 200"
                    preserveAspectRatio="none"
                    className="absolute inset-0 h-full w-full overflow-visible"
                  >
                    <path d={c.area} fill="#1A4EBA" fillOpacity="0.07" />
                    <path
                      d={c.path}
                      fill="none"
                      stroke="var(--chart-primary)"
                      strokeWidth="1.75"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>
                  <span
                    className="absolute -mt-[4px] -ml-[4px] h-[8px] w-[8px] rounded-full bg-[#1A4EBA]"
                    style={{
                      left: c.dotLeft,
                      top: c.dotTop,
                      boxShadow: '0 0 0 2px var(--chart-dot-ring)',
                    }}
                  />
                </div>
              </div>

              <div className="flex justify-between pr-[46px] text-[11px] text-[var(--text-muted)]">
                {c.xLabels.map((lbl) => (
                  <span key={lbl}>{lbl}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <caption className="px-[18px] py-[14px] text-left text-[15px] font-semibold text-[var(--text-primary)]">
              Theo khoản thu · 6 kỳ
            </caption>
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th
                  scope="col"
                  className="h-[36px] px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Khoản thu
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Phải thu
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Đã thu
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Còn nợ
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Tỷ lệ
                </th>
              </tr>
            </thead>
            <tbody>
              {fee6PeriodTotals.map((f) => (
                <tr key={f.key}>
                  <th
                    scope="row"
                    className="h-[46px] border-t border-[var(--line-row)] px-[16px] text-left text-[14px] font-semibold text-[var(--text-primary)]"
                  >
                    {f.name}
                  </th>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] text-[var(--text-primary)] tabular-nums">
                    {formatMoney(f.dueTotal)}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] text-[var(--text-primary)] tabular-nums">
                    {formatMoney(f.collectedTotal)}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] text-[var(--danger-text)] tabular-nums">
                    {formatMoney(f.remainingTotal)}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {f.ratePercent}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
