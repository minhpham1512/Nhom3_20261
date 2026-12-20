import React from 'react'
import { CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { BILLING_MONTHS } from '../bluemoon/seed'
import { formatMoney, formatPercent, formatShortNumber, formatShortTrieu } from '../bluemoon/format'
import { KpiStrip, PageHeader } from '../../components/BlueMoonUI'
import { LineChartCard, type LineChartCardProps } from './LineChartCard'
import { useAuth } from '../auth/useAuth'
import { LiveReportsPage } from './LiveReportsPage'
import { ResidentReportSection } from './ResidentReportSection'

/** Đăng nhập thật dùng API; chế độ demo dùng dữ liệu mẫu. */
export const ReportsPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  const { user } = useAuth()
  // Cán bộ cư dân không được xem số liệu tài chính: chỉ có phần báo cáo cư dân.
  if (user?.role === 'CAN_BO_CU_DAN') return <ResidentOnlyReportsPage />
  return liveMode ? <LiveReportsPage /> : <DemoReportsPage />
}

const ResidentOnlyReportsPage: React.FC = () => (
  <>
    <PageHeader title="Báo cáo" subtitle="Hộ, nhân khẩu, tạm trú / tạm vắng" />
    <ResidentReportSection />
  </>
)

const DemoReportsPage: React.FC = () => {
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

  const charts: LineChartCardProps[] = [
    {
      title: 'Tỷ lệ thu theo kỳ',
      values: rateSeries,
      lo: lowRateFloor,
      hi: 100,
      formatTick: formatPercent,
      xLabels,
      latestShort: formatPercent(rateSeries[5]),
      vsText: 'kỳ 11 đang thu',
    },
    {
      title: 'Tiền đã thu theo kỳ',
      values: collectedSeries,
      formatTick: formatShortNumber,
      xLabels,
      latestShort: formatShortTrieu(paidCurrentPeriod),
      vsText: `kỳ 10: ${formatShortTrieu(collectedSeries[4])}`,
    },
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
            <LineChartCard key={c.title} {...c} />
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
