import React, { useState } from 'react'
import { CircleCheck, Clock, Users, Wallet } from 'lucide-react'
import { formatMoney, formatPercent, formatShortNumber, formatShortTrieu } from '../bluemoon/format'
import { KpiStrip, PageHeader, SectionNotice, SegmentedControl } from '../../components/BlueMoonUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { LineChartCard } from './LineChartCard'
import { ResidentReportSection } from './ResidentReportSection'
import {
  PERIOD_LABEL,
  type PeriodType,
  type ReportFormat,
  downloadFeeReport,
  shortPeriodLabel,
  statsRange,
  useStats,
} from './reportsApi'

const TH_FIRST = 'h-[36px] px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]'
const TH = 'h-[36px] px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]'
const ROW_HEAD =
  'h-[46px] border-t border-[var(--line-row)] px-[16px] text-left text-[14px] font-semibold text-[var(--text-primary)]'
const CELL = 'border-t border-[var(--line-row)] px-[16px] text-right text-[14px] text-[var(--text-primary)] tabular-nums'

const PERIOD_TYPES: PeriodType[] = ['MONTH', 'QUARTER', 'YEAR']
const THIS_YEAR = new Date().getFullYear()
const YEARS = Array.from({ length: 6 }, (_, i) => THIS_YEAR - i)

/** YYYY-MM-DD → dd/mm/yyyy */
const dmy = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const ratePercent = (collected: number, due: number) => (due ? (collected / due) * 100 : 0)

/** Trang Báo cáo khi đăng nhập thật: GET /api/stats (US25), xuất file qua GET /api/reports/fees (US26). */
export const LiveReportsPage: React.FC = () => {
  const { flash } = useBlueMoon()
  const { user } = useAuth()
  // Báo cáo hộ và nhân khẩu (US12) chỉ dành cho Trưởng BQT và Admin
  const canExportResidents = user?.role === 'TRUONG_BQT' || user?.role === 'ADMIN'
  const [periodType, setPeriodType] = useState<PeriodType>('MONTH')
  const [year, setYear] = useState(THIS_YEAR)
  // Định dạng đang xuất; khác null thì khoá cả hai nút để không gửi trùng request
  const [exporting, setExporting] = useState<ReportFormat | null>(null)
  const stats = useStats(periodType, year)
  const s = stats.data
  const { from, to } = statsRange(periodType, year)

  const due = s?.totals?.amountDue ?? 0
  const collected = s?.totals?.amountCollected ?? 0
  const remaining = s?.totals?.amountRemaining ?? 0
  const householdsPaid = s?.totals?.householdsPaid ?? 0
  const householdsTotal = s?.totals?.householdsTotal ?? 0

  const periods = s?.byPeriod ?? []
  const xLabels = periods.map((p) => shortPeriodLabel(p.period ?? ''))
  const rateSeries = periods.map((p) => ratePercent(p.amountCollected ?? 0, p.amountDue ?? 0))
  const collectedSeries = periods.map((p) => p.amountCollected ?? 0)
  // Kỳ gần nhất đã lập phí: dòng tóm tắt trên biểu đồ không rơi vào kỳ tương lai còn trống
  const latest = Math.max(0, periods.findLastIndex((p) => (p.amountDue ?? 0) > 0))
  const prev = latest > 0 ? latest - 1 : null

  const fees = s?.byFee ?? []
  const campaigns = s?.byCampaign ?? []
  const loadState = { loading: stats.loading && !s, error: stats.error, forbidden: false }

  // Thẻ KPI: "…" khi đang tải, "—" khi lỗi
  const kpi = (value: () => string) => (s ? value() : stats.error ? '—' : '…')

  const exportReport = async (format: ReportFormat) => {
    const name = format === 'pdf' ? 'PDF' : 'Excel'
    setExporting(format)
    try {
      await downloadFeeReport(format, periodType, year)
      flash(`Đã tải báo cáo ${name}.`)
    } catch (err) {
      flash(apiErrorMessage(err, `Không xuất được báo cáo ${name}. Vui lòng thử lại.`))
    } finally {
      setExporting(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Báo cáo"
        subtitle={`${dmy(from)} – ${dmy(to)}`}
        actions={[
          {
            label: exporting === 'xlsx' ? 'Đang xuất Excel…' : 'Xuất Excel',
            onClick: () => exportReport('xlsx'),
            disabled: exporting !== null,
          },
          {
            label: exporting === 'pdf' ? 'Đang xuất PDF…' : 'Xuất PDF',
            onClick: () => exportReport('pdf'),
            disabled: exporting !== null,
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Phải thu',
            value: kpi(() => formatShortTrieu(due)),
            sub: 'theo kỳ phải nộp',
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Đã thu',
            value: kpi(() => formatShortTrieu(collected)),
            sub: kpi(() => `${formatPercent(s?.totals?.collectionRate ?? 0)} tổng phải thu`),
            icon: CircleCheck,
            tone: 'success',
            subTone: 'success',
          },
          {
            label: 'Còn nợ',
            value: kpi(() => formatShortTrieu(remaining)),
            sub: kpi(() => `${householdsTotal - householdsPaid} hộ chưa nộp đủ`),
            icon: Clock,
            tone: 'warning',
            valueTone: 'danger',
          },
          {
            label: 'Hộ đã nộp đủ',
            value: kpi(() => `${householdsPaid}/${householdsTotal}`),
            sub: 'mọi khoản trong khoảng thống kê',
            icon: Users,
            tone: 'primary',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-[var(--line-divider)] px-[18px] py-[8px]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">Theo kỳ</h2>
          <div className="flex flex-wrap items-center gap-[10px]">
            <SegmentedControl
              ariaLabel="Độ chi tiết"
              value={periodType}
              onChange={setPeriodType}
              options={PERIOD_TYPES.map((v) => ({ value: v, label: PERIOD_LABEL[v] }))}
            />
            <select
              aria-label="Năm"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className={cn(INPUT_CLASS, 'h-[34px]')}
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {periodType === 'YEAR' ? `${y - 4} – ${y}` : y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {s && periods.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]">
            <LineChartCard
              title="Tỷ lệ thu theo kỳ"
              values={rateSeries}
              hi={100}
              formatTick={formatPercent}
              xLabels={xLabels}
              latestShort={`${xLabels[latest]}: ${formatPercent(rateSeries[latest])}`}
              vsText={prev !== null ? `${xLabels[prev]}: ${formatPercent(rateSeries[prev])}` : undefined}
            />
            <LineChartCard
              title="Tiền đã thu theo kỳ"
              values={collectedSeries}
              formatTick={formatShortNumber}
              xLabels={xLabels}
              latestShort={`${xLabels[latest]}: ${formatShortTrieu(collectedSeries[latest])}`}
              vsText={prev !== null ? `${xLabels[prev]}: ${formatShortTrieu(collectedSeries[prev])}` : undefined}
            />
          </div>
        ) : (
          <SectionNotice state={loadState} empty={!!s} />
        )}
      </section>

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse">
            <caption className="px-[18px] py-[14px] text-left text-[15px] font-semibold text-[var(--text-primary)]">
              Theo khoản thu
            </caption>
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th scope="col" className={TH_FIRST}>Khoản thu</th>
                <th scope="col" className={TH}>Phải thu</th>
                <th scope="col" className={TH}>Đã thu</th>
                <th scope="col" className={TH}>Còn nợ</th>
                <th scope="col" className={TH}>Hộ nộp đủ</th>
                <th scope="col" className={TH}>Tỷ lệ</th>
              </tr>
            </thead>
            <tbody>
              {fees.map((f) => (
                <tr key={f.feeId}>
                  <th scope="row" className={ROW_HEAD}>{f.feeName}</th>
                  <td className={CELL}>{formatMoney(f.amountDue ?? 0)}</td>
                  <td className={CELL}>{formatMoney(f.amountCollected ?? 0)}</td>
                  <td className={cn(CELL, 'text-[var(--danger-text)]')}>{formatMoney(f.amountRemaining ?? 0)}</td>
                  <td className={CELL}>{f.householdsPaid ?? 0}</td>
                  <td className={cn(CELL, 'font-semibold')}>{(f.collectionRate ?? 0).toLocaleString('vi-VN')}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <SectionNotice
            state={loadState}
            empty={!!s && fees.length === 0}
            emptyText="Chưa lập khoản phải nộp nào trong khoảng này."
          />
        </div>
      </section>

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse">
            <caption className="px-[18px] py-[14px] text-left text-[15px] font-semibold text-[var(--text-primary)]">
              Theo đợt đóng góp
            </caption>
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th scope="col" className={TH_FIRST}>Đợt đóng góp</th>
                <th scope="col" className={TH}>Tổng tiền</th>
                <th scope="col" className={TH}>Số hộ đóng góp</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c.campaignId}>
                  <th scope="row" className={ROW_HEAD}>{c.campaignName}</th>
                  <td className={CELL}>{formatMoney(c.totalAmount ?? 0)}</td>
                  <td className={CELL}>{c.householdsContributed ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <SectionNotice
            state={loadState}
            empty={!!s && campaigns.length === 0}
            emptyText="Không có khoản đóng góp nào nhận trong khoảng này."
          />
        </div>
      </section>

      {canExportResidents && <ResidentReportSection />}
    </>
  )
}
