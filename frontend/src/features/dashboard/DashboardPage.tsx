import React, { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Banknote,
  Bell,
  CalendarClock,
  CalendarPlus,
  CircleCheck,
  Clock,
  HandHeart,
  House,
  Percent,
  TriangleAlert,
  Wallet,
} from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { BILLING_MONTHS, ROLE_LABELS } from '../bluemoon/seed'
import {
  formatMoney,
  formatPercent,
  formatShortTrieu,
  getInitials,
  niceCeiling,
} from '../bluemoon/format'
import { PageHeader, SegmentedControl, StatusBadge, type KpiTone } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'
import { reveal, useReveal } from '../../lib/reveal'

type OverviewRole = 'acct' | 'bqt'

interface OverviewKpi {
  label: string
  value: string
  sub: string
  icon: React.ComponentType<{ className?: string }>
  tone: KpiTone
  valueDanger?: boolean
  valueSuccess?: boolean
  subTone?: 'danger' | 'success'
}

const KPI_ICON_CLASSES: Record<KpiTone, string> = {
  primary: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
  success: 'bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]',
  warning: 'bg-[var(--kpi-warning-bg)] text-[var(--kpi-warning-ink)]',
  danger: 'bg-[var(--danger-bg)] text-[var(--danger-text)]',
}

const WEEK_DAYS = [
  { n: 13, dow: 'T6', dot: 'none', title: '' },
  { n: 14, dow: 'T7', dot: 'none', title: '' },
  { n: 15, dow: 'CN', dot: 'due', title: '15/11: hạn nộp kỳ 11' },
  { n: 16, dow: 'T2', dot: 'none', title: 'Hôm nay', today: true },
  { n: 17, dow: 'T3', dot: 'none', title: '' },
  { n: 18, dow: 'T4', dot: 'remind', title: '18/11: nhắc nộp đợt 2' },
  { n: 19, dow: 'T5', dot: 'none', title: '' },
] as const

export const DashboardPage: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  // Hiệu ứng hiện dần như trang giới thiệu
  const rootRef = useRef<HTMLDivElement>(null)
  useReveal(rootRef)
  const {
    households,
    totalAreaM2,
    dueCurrentPeriod,
    paidCurrentPeriod,
    countPaidFull,
    countPartial,
    countUnpaid,
    overdueHouseholds,
    overdueSum,
    totalDebtAll,
    overdue3PlusHouseholds,
    overdue3PlusSum,
    receiptsTodayCount,
    priorCollectionRates,
    octoberCumulative,
    octoberDaily,
    octoberFullCounts,
    currentDailyCollected,
    currentCumulativeCollected,
    historySnapshots,
    campaigns,
    remindedApartments,
    remindApartment,
  } = useBlueMoon()

  const [roleView, setRoleView] = useState<OverviewRole>(() =>
    user?.role === 'TRUONG_BQT' ? 'bqt' : 'acct',
  )

  const isBqt = roleView === 'bqt'
  const unpaidCount = countPartial + countUnpaid
  const dayIdx = 15

  // Dual bar chart (6 periods x 2 mandatory fees)
  const feeSeries = [
    { name: 'Phí dịch vụ', unitPrice: 5000 },
    { name: 'Phí quản lý', unitPrice: 7000 },
  ].map((f) =>
    BILLING_MONTHS.map(
      (_m, mi) =>
        totalAreaM2 * f.unitPrice -
        households.reduce(
          (sum, hh) =>
            sum +
            hh.outstandingItems
              .filter((x) => x.monthIndex === mi && x.feeName === f.name)
              .reduce((s, x) => s + x.remainAmount, 0),
          0,
        ),
    ),
  )

  const barMax = niceCeiling(Math.max(...feeSeries[0], ...feeSeries[1]))
  const barTicks = [formatShortTrieu(barMax), formatShortTrieu(barMax / 2), '0']
  const barGroups = BILLING_MONTHS.map((m, mi) => ({
    label: `${m}/26`,
    isCurrent: mi === 5,
    heightA: `${(feeSeries[0][mi] / barMax) * 100}%`,
    heightB: `${(feeSeries[1][mi] / barMax) * 100}%`,
    title: `Kỳ ${m}/2026 · Dịch vụ ${formatShortTrieu(feeSeries[0][mi])} · Quản lý ${formatShortTrieu(feeSeries[1][mi])}`,
  }))

  // Donut chart
  const due6 = dueCurrentPeriod * 6
  const collected6 = due6 - totalDebtAll
  const donutRatio = isBqt ? collected6 / due6 : paidCurrentPeriod / dueCurrentPeriod
  const donutPct = `${Math.round(donutRatio * 100)}%`
  const donutDash = `${(donutRatio * 301.59).toFixed(1)} 301.59`

  // KPIs
  const cumDeltaPct = ((currentCumulativeCollected[dayIdx] / (octoberCumulative[dayIdx] || 1) - 1) * 100)
  const fullDiff = countPaidFull - octoberFullCounts[dayIdx]
  const overdueDeltaPct = Math.round((overdueSum / (historySnapshots[3].sum || 1) - 1) * 100)

  const kpis: OverviewKpi[] = isBqt
    ? [
        {
          label: 'Nợ quá hạn',
          value: formatShortTrieu(overdueSum),
          sub: `${overdueDeltaPct >= 0 ? '+' : ''}${overdueDeltaPct}% so với đầu kỳ 10`,
          icon: TriangleAlert,
          tone: 'primary',
          valueDanger: true,
          subTone: 'danger',
        },
        {
          label: 'Căn nợ quá hạn',
          value: `${overdueHouseholds.length}/96`,
          sub: `đầu kỳ 10: ${historySnapshots[3].count} căn`,
          icon: House,
          tone: 'success',
          valueDanger: true,
          subTone: 'danger',
        },
        {
          label: 'Nợ từ 3 kỳ',
          value: formatShortTrieu(overdue3PlusSum),
          sub: `${overdue3PlusHouseholds.length} căn · cần xử lý`,
          icon: Clock,
          tone: 'warning',
          valueDanger: true,
          subTone: 'danger',
        },
        {
          label: 'Tỷ lệ thu kỳ 10',
          value: formatPercent(priorCollectionRates[4]),
          sub: `kỳ 09: ${formatPercent(priorCollectionRates[3])}`,
          icon: Percent,
          tone: 'danger',
          valueSuccess: true,
          subTone: 'success',
        },
      ]
    : [
        {
          label: 'Đã thu kỳ 11',
          value: formatShortTrieu(paidCurrentPeriod),
          sub: `${Math.round((paidCurrentPeriod / dueCurrentPeriod) * 100)}% của ${formatShortTrieu(dueCurrentPeriod)} · ${cumDeltaPct >= 0 ? '+' : ''}${cumDeltaPct.toFixed(1).replace('.', ',')}% vs kỳ 10`,
          icon: Wallet,
          tone: 'primary',
        },
        {
          label: 'Thu hôm nay',
          value: formatShortTrieu(currentDailyCollected[dayIdx]),
          sub: `${receiptsTodayCount} phiếu · kỳ 10: ${formatShortTrieu(octoberDaily[dayIdx])}`,
          icon: Banknote,
          tone: 'success',
        },
        {
          label: 'Căn chưa nộp đủ',
          value: String(unpaidCount),
          sub: `${countUnpaid} chưa nộp · ${countPartial} nộp thiếu`,
          icon: House,
          tone: 'warning',
        },
        {
          label: 'Căn nộp đủ',
          value: `${countPaidFull}/96`,
          sub: `${fullDiff >= 0 ? '+' : ''}${fullDiff} căn so với kỳ 10`,
          icon: CircleCheck,
          tone: 'danger',
          subTone: 'success',
        },
      ]

  const remindRows = households
    .filter((h) => h.k11ComputedStatus !== 'D')
    .sort((a, b) => b.currentPeriodRemain - a.currentPeriodRemain)
    .slice(0, 6)

  const bqtRows = overdueHouseholds
    .slice()
    .sort((a, b) => b.overduePeriodCount - a.overduePeriodCount || b.overdueRemain - a.overdueRemain)
    .slice(0, 6)

  const profileStats = isBqt
    ? [
        { value: String(overdueHouseholds.length), label: 'Căn nợ quá hạn' },
        { value: String(overdue3PlusHouseholds.length), label: 'Nợ từ 3 kỳ' },
        { value: formatPercent(priorCollectionRates[4]), label: 'Tỷ lệ kỳ 10' },
      ]
    : [
        { value: String(receiptsTodayCount), label: 'Phiếu hôm nay' },
        { value: String(unpaidCount), label: 'Căn cần nhắc' },
        { value: String(Object.keys(remindedApartments).length), label: 'Đã nhắc' },
      ]

  const displayName = user?.fullName || 'Quản trị viên'
  const roleSubtitle = `${isBqt ? 'Ban quản trị' : user ? ROLE_LABELS[user.role] : 'Kế toán'} · BQT BlueMoon`

  // Đợt đang mở đầu tiên; dữ liệu thật có thể chưa có đợt nào.
  const featuredCampaign = campaigns.find((c) => c.open) ?? campaigns[0]

  const upcomingCards = [
    isBqt
      ? {
          icon: TriangleAlert,
          title: 'Xử lý nợ từ 3 kỳ',
          sub: `${overdue3PlusHouseholds.length} căn · ${formatShortTrieu(overdue3PlusSum)}`,
          tintClass: 'bg-[var(--danger-bg)] text-[var(--danger-text)]',
          onClick: () => navigate('/debts?filter=old'),
        }
      : {
          icon: Bell,
          title: 'Nhắc nộp phí đợt 2',
          sub: `${unpaidCount} căn · 18/11`,
          tintClass: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
          onClick: () => navigate('/ledger?filter=unpaid'),
        },
    {
      icon: HandHeart,
      title: featuredCampaign ? featuredCampaign.name : 'Đợt đóng góp',
      sub: featuredCampaign
        ? `Kết thúc ${featuredCampaign.toDate.slice(0, 5)}` +
          (featuredCampaign.participatingCount === null
            ? ''
            : ` · ${featuredCampaign.participatingCount}/96 căn`)
        : 'Chưa có đợt nào đang mở',
      tintClass: 'bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]',
      onClick: () => navigate('/campaigns'),
    },
    {
      icon: CalendarPlus,
      title: 'Sinh phí kỳ 12/2026',
      sub: '01/12 · tự động cho 96 căn',
      tintClass: 'bg-[var(--kpi-warning-bg)] text-[var(--kpi-warning-ink)]',
      onClick: () => navigate('/fees'),
    },
    {
      icon: CalendarClock,
      title: 'Hạn nộp kỳ 12',
      sub: '15/12/2026',
      tintClass: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
      onClick: () => navigate('/ledger'),
    },
  ]

  return (
    // display: contents để không đổi bố cục của khung trang
    <div ref={rootRef} className="contents">
      <PageHeader
        title="Tổng quan"
        subtitle="Kỳ 11/2026"
        rightExtra={
          <SegmentedControl
            ariaLabel="Vai trò"
            variant="role"
            value={roleView}
            onChange={setRoleView}
            options={[
              { value: 'acct', label: 'Kế toán' },
              { value: 'bqt', label: 'Ban quản trị' },
            ]}
          />
        }
      />

      <div className="flex flex-wrap items-start gap-[24px]">
        {/* Cột chính */}
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-[20px]">
          {/* Banner */}
          <section {...reveal('up')} className="bg-banner-hero relative flex min-h-[172px] flex-wrap items-center gap-[20px] overflow-hidden rounded-[10px] px-[28px] py-[24px] text-white">
            <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-[8px]">
              <span className="text-[13px] text-[#C9DAF8]">
                Chào buổi sáng · Thứ Hai 16/11/2026
              </span>
              <h2 className="m-0 text-[24px] leading-[32px] font-semibold text-pretty">
                {isBqt
                  ? `Nợ quá hạn ${formatShortTrieu(overdueSum)} ở ${overdueHouseholds.length} căn`
                  : `Còn ${unpaidCount} căn chưa nộp đủ kỳ 11`}
              </h2>
              <p className="m-0 max-w-[440px] text-[14px] leading-[21px] text-[#DCE7FB]">
                {isBqt
                  ? `${overdue3PlusHouseholds.length} căn nợ từ 3 kỳ trở lên, tổng ${formatShortTrieu(overdue3PlusSum)}. Nên lên kế hoạch làm việc trực tiếp với các hộ này.`
                  : `Đã thu ${Math.round((paidCurrentPeriod / dueCurrentPeriod) * 100)}% số phải thu. Hạn nộp đã qua 1 ngày, nên gửi nhắc cho các căn còn thiếu.`}
              </p>
              <div className="mt-[6px] flex">
                <button
                  type="button"
                  onClick={() => navigate(isBqt ? '/debts?filter=old' : '/ledger?filter=unpaid')}
                  className="h-[38px] rounded-[10px] border-0 bg-[#71DDB1] px-[18px] text-[14px] font-semibold text-[#0B2E6E] transition-[background-color] duration-150 hover:bg-[#8BE5C1]"
                >
                  {isBqt ? 'Mở Công nợ' : 'Mở Sổ thu'}
                </button>
              </div>
            </div>

            <svg
              viewBox="0 0 220 150"
              aria-hidden="true"
              className="ml-auto aspect-[22/15] h-auto w-[220px] max-w-full flex-[0_1_220px]"
            >
              <circle cx="150" cy="84" r="70" fill="#1A55C9" />
              <rect x="106" y="28" width="70" height="118" rx="5" fill="#3C74DE" />
              <rect x="100" y="22" width="82" height="9" rx="4" fill="#5B8EEA" />
              {[40, 58, 76, 94, 112].map((y, r) =>
                [118, 136, 154].map((x, c) => {
                  const lit = (r === 1 && c === 1) || (r === 3 && c === 0) || (r === 4 && c === 1)
                  return (
                    <rect
                      key={`${x}-${y}`}
                      x={x}
                      y={y}
                      width="10"
                      height="10"
                      rx="2"
                      fill={lit ? '#FFE08A' : '#9CC0FA'}
                    />
                  )
                }),
              )}
              <rect x="62" y="74" width="46" height="72" rx="5" fill="#2B63D2" />
              <rect x="72" y="86" width="10" height="10" rx="2" fill="#9CC0FA" />
              <rect x="88" y="86" width="10" height="10" rx="2" fill="#9CC0FA" />
              <rect x="72" y="104" width="10" height="10" rx="2" fill="#9CC0FA" />
              <rect x="88" y="104" width="10" height="10" rx="2" fill="#FFE08A" />
              <rect x="14" y="34" width="84" height="46" rx="9" fill="#FFFFFF" />
              <circle cx="34" cy="57" r="10" fill="#71DDB1" />
              <path
                d="M29.5,57 L33,60.5 L39,53.5"
                fill="none"
                stroke="#0B2E6E"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="50" y="49" width="38" height="6" rx="3" fill="#14213D" />
              <rect x="50" y="61" width="26" height="5" rx="2.5" fill="#C9D8F2" />
              <ellipse cx="196" cy="138" rx="15" ry="5" fill="#C88A12" />
              <rect x="181" y="124" width="30" height="14" fill="#F6B93B" />
              <ellipse cx="196" cy="124" rx="15" ry="5" fill="#FFD36B" />
              <ellipse cx="196" cy="114" rx="15" ry="5" fill="#C88A12" />
              <rect x="181" y="104" width="30" height="10" fill="#F6B93B" />
              <ellipse cx="196" cy="104" rx="15" ry="5" fill="#FFD36B" />
              <path d="M40,146 L216,146" fill="none" stroke="#71DDB1" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </section>

          {/* 4 KPI cards */}
          <section
            aria-label="Chỉ số"
            className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,140px),1fr))] gap-[16px]"
          >
            {kpis.map((k, i) => {
              const Icon = k.icon
              return (
                <div
                  key={k.label}
                  {...reveal('up', i * 90)}
                  className="flex min-w-0 flex-col gap-[12px] rounded-[10px] bg-[var(--bg-surface)] p-[18px]"
                >
                  <span
                    className={cn(
                      'flex h-[44px] w-[44px] items-center justify-center rounded-full',
                      KPI_ICON_CLASSES[k.tone],
                    )}
                  >
                    <Icon className="h-[20px] w-[20px]" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-[2px]">
                    <span className="text-[13px] text-[var(--text-secondary)]">{k.label}</span>
                    <span
                      className={cn(
                        'text-[22px] leading-tight font-semibold whitespace-nowrap tabular-nums',
                        k.valueDanger
                          ? 'text-[var(--danger-text)]'
                          : k.valueSuccess
                            ? 'text-[var(--success-text)]'
                            : 'text-[var(--text-primary)]',
                      )}
                    >
                      {k.value}
                    </span>
                    <span
                      className={cn(
                        'text-[12px] leading-[17px]',
                        k.subTone === 'danger'
                          ? 'text-[var(--danger-text)]'
                          : k.subTone === 'success'
                            ? 'text-[var(--success-text)]'
                            : 'text-[var(--text-secondary)]',
                      )}
                    >
                      {k.sub}
                    </span>
                  </div>
                </div>
              )
            })}
          </section>

          {/* Hàng biểu đồ */}
          <div className="flex flex-wrap gap-[20px]">
            {/* Cột đôi 6 kỳ */}
            <section {...reveal('right')} className="flex min-w-0 flex-[2_1_340px] flex-col gap-[14px] rounded-[10px] bg-[var(--bg-surface)] px-[20px] py-[18px]">
              <div className="flex flex-wrap items-center justify-between gap-[12px]">
                <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
                  Đã thu theo khoản · 6 kỳ
                </h2>
                <div className="flex gap-[16px] text-[12px] text-[var(--text-secondary)]">
                  <span className="flex items-center gap-[6px]">
                    <span className="h-[10px] w-[10px] rounded-[3px] bg-[var(--chart-service)]" />
                    Phí dịch vụ
                  </span>
                  <span className="flex items-center gap-[6px]">
                    <span className="h-[10px] w-[10px] rounded-[3px] bg-[var(--chart-mgmt)]" />
                    Phí quản lý
                  </span>
                </div>
              </div>

              <div className="flex h-[210px] gap-[10px]">
                <div className="flex w-[44px] flex-col justify-between pb-[24px] text-right text-[11px] text-[var(--text-muted)]">
                  {barTicks.map((t) => (
                    <span key={t}>{t}</span>
                  ))}
                </div>
                <div className="flex min-w-0 flex-1 gap-[8px]">
                  {barGroups.map((g) => (
                    <div
                      key={g.label}
                      title={g.title}
                      className="flex min-w-0 flex-1 flex-col items-center gap-[8px]"
                    >
                      <div className="flex w-full flex-1 items-end justify-center gap-[5px] border-b border-[var(--line-divider)]">
                        <span
                          className="w-[12px] rounded-t-[6px] rounded-b-[2px] bg-[var(--chart-service)] transition-[height] duration-200"
                          style={{ height: g.heightA }}
                        />
                        <span
                          className="w-[12px] rounded-t-[6px] rounded-b-[2px] bg-[var(--chart-mgmt)] transition-[height] duration-200"
                          style={{ height: g.heightB }}
                        />
                      </div>
                      <span
                        className={cn(
                          'text-[11px]',
                          g.isCurrent
                            ? 'font-semibold text-[var(--primary-text)]'
                            : 'font-normal text-[var(--text-secondary)]',
                        )}
                      >
                        {g.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Vòng tròn Tiền đã thu */}
            <section {...reveal('left', 120)} className="flex min-w-0 flex-[1_1_220px] flex-col gap-[14px] rounded-[10px] bg-[var(--bg-surface)] px-[20px] py-[18px]">
              <div className="flex items-baseline justify-between gap-[8px]">
                <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
                  Tiền đã thu
                </h2>
                <span className="text-[12px] text-[var(--text-secondary)]">
                  {isBqt ? '6 kỳ gần nhất' : 'Kỳ 11/2026'}
                </span>
              </div>

              <div className="relative h-[150px] w-[150px] self-center">
                <svg
                  viewBox="0 0 120 120"
                  role="img"
                  aria-label={`Đã thu ${donutPct} số phải thu`}
                  className="h-full w-full -rotate-90"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="var(--primary-tint)"
                    strokeWidth="14"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="var(--chart-primary)"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeDasharray={donutDash}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[26px] font-semibold text-[var(--text-primary)] tabular-nums">
                    {donutPct}
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">phải thu</span>
                </div>
              </div>

              <div className="flex flex-col gap-[8px] text-[13px]">
                <div className="flex justify-between gap-[8px]">
                  <span className="flex items-center gap-[6px] text-[var(--text-secondary)]">
                    <span className="h-[8px] w-[8px] rounded-full bg-[var(--chart-primary)]" />
                    Đã thu
                  </span>
                  <b className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatShortTrieu(isBqt ? collected6 : paidCurrentPeriod)}
                  </b>
                </div>
                <div className="flex justify-between gap-[8px]">
                  <span className="flex items-center gap-[6px] text-[var(--text-secondary)]">
                    <span className="h-[8px] w-[8px] rounded-full bg-[var(--chart-rem-dot)]" />
                    Còn phải thu
                  </span>
                  <b className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatShortTrieu(isBqt ? totalDebtAll : dueCurrentPeriod - paidCurrentPeriod)}
                  </b>
                </div>
              </div>
            </section>
          </div>

          {/* Danh sách */}
          <section {...reveal('up')} className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
            <div className="flex h-[56px] items-center justify-between px-[20px]">
              <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
                {isBqt ? 'Căn nợ lâu nhất' : 'Cần nhắc nộp kỳ 11'}
              </h2>
              <button
                type="button"
                onClick={() => navigate(isBqt ? '/debts?filter=old' : '/ledger?filter=unpaid')}
                className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
              >
                {isBqt ? 'Mở Công nợ' : `Mở Sổ thu · ${unpaidCount} căn`}
              </button>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[620px]">
                {!isBqt
                  ? remindRows.map((h) => {
                      const done = Boolean(remindedApartments[h.apartmentCode])
                      const isPartial = h.k11ComputedStatus === 'T'
                      return (
                        <div
                          key={h.apartmentCode}
                          className="grid min-h-[58px] grid-cols-[36px_64px_minmax(0,1fr)_130px_96px_84px] items-center gap-[12px] border-t border-[var(--line-divider)] px-[20px] text-[14px]"
                        >
                          <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-[var(--primary-tint)] text-[12px] font-semibold text-[var(--primary-text)]">
                            {getInitials(h.headOfHouseholdName)}
                          </span>
                          <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                            {h.apartmentCode}
                          </b>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-[var(--text-primary)]">
                              {h.headOfHouseholdName}
                            </span>
                            <span className="text-[12px] text-[var(--text-secondary)]">
                              {done ? 'Nhắc 16/11' : 'Chưa nhắc'}
                            </span>
                          </span>
                          <span className="text-right font-semibold text-[var(--text-primary)] tabular-nums">
                            {formatMoney(h.currentPeriodRemain)}
                          </span>
                          <span>
                            <StatusBadge pill tone={isPartial ? 'warning' : 'danger'}>
                              {isPartial ? 'Nộp thiếu' : 'Chưa nộp'}
                            </StatusBadge>
                          </span>
                          <button
                            type="button"
                            disabled={done}
                            onClick={() => remindApartment(h.apartmentCode)}
                            className={cn(
                              'h-[34px] rounded-[10px] border bg-[var(--bg-surface)] text-[13px] font-semibold transition-[background-color] duration-150',
                              done
                                ? 'border-[var(--line-card)] text-[var(--text-muted)]'
                                : 'border-[var(--primary-border)] text-[var(--primary-text)] hover:bg-[var(--bg-surface-subtle)]',
                            )}
                          >
                            {done ? 'Đã nhắc' : 'Nhắc'}
                          </button>
                        </div>
                      )
                    })
                  : bqtRows.map((h) => {
                      const tone =
                        h.overduePeriodCount >= 3
                          ? 'danger'
                          : h.overduePeriodCount === 2
                            ? 'warning'
                            : 'neutral'
                      return (
                        <div
                          key={h.apartmentCode}
                          className="grid min-h-[58px] grid-cols-[36px_64px_minmax(0,1fr)_130px_96px_84px] items-center gap-[12px] border-t border-[var(--line-divider)] px-[20px] text-[14px]"
                        >
                          <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-[var(--primary-tint)] text-[12px] font-semibold text-[var(--primary-text)]">
                            {getInitials(h.headOfHouseholdName)}
                          </span>
                          <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                            {h.apartmentCode}
                          </b>
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-[var(--text-primary)]">
                              {h.headOfHouseholdName}
                            </span>
                            <span className="text-[12px] text-[var(--text-secondary)]">
                              {h.oldestOverdueMonthIndex !== null
                                ? `${BILLING_MONTHS[h.oldestOverdueMonthIndex]}/2026`
                                : '11/2026'}
                            </span>
                          </span>
                          <span className="text-right font-semibold text-[var(--text-primary)] tabular-nums">
                            {formatMoney(h.overdueRemain)}
                          </span>
                          <span>
                            <StatusBadge pill tone={tone}>
                              {h.overduePeriodCount} kỳ
                            </StatusBadge>
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate(`/households/${h.apartmentCode}?tab=debt`)}
                            className="h-[34px] rounded-[10px] border border-[var(--primary-border)] bg-[var(--bg-surface)] text-[13px] font-semibold text-[var(--primary-text)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
                          >
                            Hồ sơ
                          </button>
                        </div>
                      )
                    })}
              </div>
            </div>
          </section>
        </div>

        {/* Cột phải */}
        <aside
          {...reveal('left', 150)}
          aria-label="Hồ sơ và lịch"
          className="flex min-w-0 flex-[1_1_280px] flex-col gap-[22px] rounded-[13px] bg-[var(--bg-surface)] px-[20px] py-[24px] lg:sticky lg:top-[20px]"
        >
          <div className="flex flex-col items-center gap-[6px] text-center">
            <span className="mb-[4px] flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[var(--primary-tint)] text-[24px] font-semibold text-[var(--primary-text)]">
              {getInitials(displayName)}
            </span>
            <b className="text-[16px] font-semibold text-[var(--text-primary)]">{displayName}</b>
            <span className="text-[13px] text-[var(--text-secondary)]">{roleSubtitle}</span>
          </div>

          <div className="grid grid-cols-3 gap-[6px] border-y border-[var(--line-divider)] py-[14px]">
            {profileStats.map((s) => (
              <div key={s.label} className="flex flex-col items-center gap-[2px] text-center">
                <b className="text-[17px] font-semibold text-[var(--primary-text)] tabular-nums">
                  {s.value}
                </b>
                <span className="text-[11px] leading-[15px] text-[var(--text-secondary)]">
                  {s.label}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-[12px]">
            <h2 className="m-0 text-[15px] font-semibold text-[var(--text-secondary-strong)]">
              Tháng 11/2026
            </h2>
            <div className="grid grid-cols-7 gap-[2px]">
              {WEEK_DAYS.map((d) => {
                const isToday = 'today' in d && d.today
                return (
                  <div
                    key={d.n}
                    title={d.title}
                    className={cn(
                      'flex flex-col items-center gap-[8px] rounded-[20px] pt-[10px] pb-[8px]',
                      isToday && 'bg-[rgba(113,221,177,.16)]',
                    )}
                  >
                    <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                      {d.dow}
                    </span>
                    <span
                      className={cn(
                        'text-[15px] tabular-nums',
                        isToday
                          ? 'font-bold text-[var(--today-text)]'
                          : 'font-medium text-[var(--text-secondary-strong)]',
                      )}
                    >
                      {d.n}
                    </span>
                    <span
                      className="h-[5px] w-[5px] rounded-full"
                      style={{
                        backgroundColor:
                          d.dot === 'due'
                            ? '#E2574C'
                            : d.dot === 'remind'
                              ? '#1A4EBA'
                              : 'transparent',
                      }}
                    />
                  </div>
                )
              })}
            </div>
            <div className="flex gap-[14px] text-[11px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-[5px]">
                <span className="h-[6px] w-[6px] rounded-full bg-[#E2574C]" />
                Hạn nộp
              </span>
              <span className="flex items-center gap-[5px]">
                <span className="h-[6px] w-[6px] rounded-full bg-[#1A4EBA]" />
                Nhắc nộp
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-[10px]">
            <h2 className="m-0 text-[15px] font-semibold text-[var(--text-secondary-strong)]">
              Sắp tới
            </h2>
            {upcomingCards.map((u, i) => {
              const Icon = u.icon
              return (
                <button
                  key={u.title}
                  {...reveal('up', 300 + i * 80)}
                  type="button"
                  onClick={u.onClick}
                  className="flex items-center gap-[12px] rounded-[16px] border-0 bg-[var(--bg-surface-subtle)] px-[14px] py-[12px] text-left transition-[background-color] duration-150 hover:bg-[var(--bg-surface-hover-2)]"
                >
                  <span
                    className={cn(
                      'flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[12px]',
                      u.tintClass,
                    )}
                  >
                    <Icon className="h-[17px] w-[17px]" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      {u.title}
                    </span>
                    <span className="text-[12px] text-[var(--text-secondary)]">{u.sub}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </aside>
      </div>
    </div>
  )
}
