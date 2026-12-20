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
import { ROLE_LABELS } from '../bluemoon/seed'
import { formatMoney, formatShortTrieu, getInitials, niceCeiling } from '../bluemoon/format'
import { PageHeader, SectionNotice, StatusBadge, type KpiTone } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'
import { reveal, useReveal } from '../../lib/reveal'
import type { RemindRow } from './finance/financeModel'
import { useDemoFinance } from './finance/useDemoFinance'
import { useLiveFinance } from './finance/useLiveFinance'

/** Kiểu hiển thị số liệu tài chính: `acct` cho người thu tiền, `bqt` cho người chỉ theo dõi. */
export type FinanceView = 'acct' | 'bqt'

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

/** Số dòng tối đa của danh sách trên Tổng quan */
const LIST_LIMIT = 6

/** Tỷ lệ 0–1, null nếu chưa có phải thu. */
const ratio = (collected: number, due: number) => (due > 0 ? collected / due : null)
/** 0,523 → "52%"; null → "—" */
const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 100)}%`)

function greeting(hour: number): string {
  if (hour < 11) return 'Chào buổi sáng'
  if (hour < 14) return 'Chào buổi trưa'
  if (hour < 18) return 'Chào buổi chiều'
  return 'Chào buổi tối'
}

/**
 * Tổng quan tài chính dùng chung cho Kế toán (`acct`) và Ban quản trị (`bqt`).
 * Chỉ kiểu `acct` có nút thao tác (Nhắc nộp).
 * Số liệu lấy từ FinanceModel: API thật khi đăng nhập thật, dữ liệu mẫu ở chế độ demo.
 * `asideExtra`: khối thêm ở cuối cột phải, dành cho nội dung riêng của từng vai trò.
 */
export const FinanceOverview: React.FC<{ view: FinanceView; asideExtra?: React.ReactNode }> = ({
  view,
  asideExtra,
}) => {
  const { user } = useAuth()
  const navigate = useNavigate()
  // Hiệu ứng hiện dần như trang giới thiệu
  const rootRef = useRef<HTMLDivElement>(null)
  useReveal(rootRef)
  const { campaigns, liveMode, householdTotals } = useBlueMoon()

  const demo = useDemoFinance()
  const live = useLiveFinance(liveMode)
  const m = liveMode ? live : demo

  // Giờ lúc mở trang, cho lời chào ở banner
  const [openedHour] = useState(() => new Date().getHours())
  // Hộ đang được gửi nhắc (chặn bấm 2 lần khi đang chờ API)
  const [sending, setSending] = useState<string | null>(null)
  const handleRemind = async (row: RemindRow) => {
    setSending(row.apartmentCode)
    try {
      await m.remind(row)
    } finally {
      setSending(null)
    }
  }

  const isBqt = view === 'bqt'
  const { current, previous, overdue, period } = m
  const unpaidCount = current.partial + current.unpaid
  const currentRate = ratio(current.collected, current.due)
  const debtsPath = liveMode ? '/debts' : '/ledger?filter=unpaid'
  // Tổng số căn để so sánh: số hộ đang ở khi dùng dữ liệu thật, 96 căn ở dữ liệu mẫu
  const totalUnits = liveMode ? (householdTotals?.count ?? current.householdsTotal) : current.householdsTotal

  // Biểu đồ cột: phải thu và đã thu, 6 kỳ
  const barMax = niceCeiling(Math.max(0, ...m.periods.map((p) => p.due)))
  const barTicks = [formatShortTrieu(barMax), formatShortTrieu(barMax / 2), '0']
  const barGroups = m.periods.map((p) => ({
    key: p.key,
    label: p.label,
    isCurrent: p.isCurrent,
    heightDue: `${(p.due / barMax) * 100}%`,
    heightCollected: `${(p.collected / barMax) * 100}%`,
    title: `Kỳ ${p.label} · Phải thu ${formatShortTrieu(p.due)} · Đã thu ${formatShortTrieu(p.collected)}`,
  }))

  // Vòng tròn: kỳ này (Kế toán) hoặc cả 6 kỳ (BQT)
  const due6 = m.periods.reduce((s, p) => s + p.due, 0)
  const collected6 = m.periods.reduce((s, p) => s + p.collected, 0)
  const donutCollected = isBqt ? collected6 : current.collected
  const donutDue = isBqt ? due6 : current.due
  const donutRatio = ratio(donutCollected, donutDue) ?? 0
  const donutPct = `${Math.round(donutRatio * 100)}%`
  const donutDash = `${(Math.min(1, donutRatio) * 301.59).toFixed(1)} 301.59`

  const kpis: OverviewKpi[] = isBqt
    ? [
        {
          label: 'Nợ các kỳ trước',
          value: formatShortTrieu(overdue.sum),
          sub: overdue.rows.length ? `${overdue.rows.length} căn còn nợ` : 'không có',
          icon: TriangleAlert,
          tone: 'primary',
          valueDanger: overdue.sum > 0,
          subTone: overdue.sum > 0 ? 'danger' : undefined,
        },
        {
          label: 'Căn nợ quá hạn',
          value: `${overdue.rows.length}/${totalUnits}`,
          sub: 'nợ từ kỳ trước trở về trước',
          icon: House,
          tone: 'success',
          valueDanger: overdue.rows.length > 0,
        },
        {
          label: 'Nợ từ 3 kỳ',
          value: formatShortTrieu(overdue.threePlusSum),
          sub: overdue.threePlusCount ? `${overdue.threePlusCount} căn · cần xử lý` : 'không có',
          icon: Clock,
          tone: 'warning',
          valueDanger: overdue.threePlusCount > 0,
          subTone: overdue.threePlusCount > 0 ? 'danger' : undefined,
        },
        {
          label: `Tỷ lệ thu kỳ ${previous?.label ?? 'trước'}`,
          value: pct(previous?.collectionRate ?? null),
          sub: `kỳ ${period.label} đến nay: ${pct(currentRate)}`,
          icon: Percent,
          tone: 'danger',
          valueSuccess: previous?.collectionRate != null,
          subTone: 'success',
        },
      ]
    : [
        {
          label: `Đã thu kỳ ${period.label}`,
          value: formatShortTrieu(current.collected),
          sub:
            `${pct(currentRate)} của ${formatShortTrieu(current.due)}` +
            (previous?.collectionRate != null ? ` · kỳ ${previous.label}: ${pct(previous.collectionRate)}` : ''),
          icon: Wallet,
          tone: 'primary',
        },
        {
          label: 'Thu hôm nay',
          value: formatShortTrieu(m.today.collected),
          sub: `${m.today.receiptCount} phiếu thu`,
          icon: Banknote,
          tone: 'success',
        },
        {
          label: 'Căn chưa nộp đủ',
          value: String(unpaidCount),
          sub: `${current.unpaid} chưa nộp · ${current.partial} nộp thiếu`,
          icon: House,
          tone: 'warning',
        },
        {
          label: 'Căn nộp đủ',
          value: `${current.paidFull}/${current.householdsTotal}`,
          sub:
            previous?.paidFull != null
              ? `kỳ ${previous.label}: ${previous.paidFull} căn`
              : `kỳ ${previous?.label ?? 'trước'}: chưa có dữ liệu`,
          icon: CircleCheck,
          tone: 'danger',
          subTone: 'success',
        },
      ]

  // Banner
  const dueNote =
    period.daysPastDue === null
      ? ''
      : period.daysPastDue > 0
        ? `Hạn nộp đã qua ${period.daysPastDue} ngày, nên gửi nhắc cho các căn còn thiếu.`
        : period.daysPastDue === 0
          ? 'Hôm nay là hạn nộp.'
          : `Còn ${-period.daysPastDue} ngày đến hạn nộp ${period.dueDateLabel}.`
  const bannerTitle = isBqt
    ? overdue.rows.length
      ? `Nợ quá hạn ${formatShortTrieu(overdue.sum)} ở ${overdue.rows.length} căn`
      : 'Không có căn nào nợ các kỳ trước'
    : current.householdsTotal === 0
      ? `Chưa lập phí kỳ ${period.label}`
      : unpaidCount > 0
        ? `Còn ${unpaidCount} căn chưa nộp đủ kỳ ${period.label}`
        : `Mọi căn đã nộp đủ kỳ ${period.label}`
  const bannerText = isBqt
    ? overdue.threePlusCount
      ? `${overdue.threePlusCount} căn nợ từ 3 kỳ trở lên, tổng ${formatShortTrieu(overdue.threePlusSum)}. Nên lên kế hoạch làm việc trực tiếp với các hộ này.`
      : `Tỷ lệ thu kỳ ${period.label} đến nay đạt ${pct(currentRate)}.`
    : current.householdsTotal === 0
      ? 'Vào mục Khoản thu để lập phí cho kỳ này.'
      : `Đã thu ${pct(currentRate)} số phải thu. ${dueNote}`.trim()

  const remindRows = m.remindRows.slice(0, LIST_LIMIT)
  const bqtRows = overdue.rows.slice(0, LIST_LIMIT)
  const remindedCount = Object.keys(m.reminded).length

  const profileStats = isBqt
    ? [
        { value: String(overdue.rows.length), label: 'Căn nợ quá hạn' },
        { value: String(overdue.threePlusCount), label: 'Nợ từ 3 kỳ' },
        { value: pct(previous?.collectionRate ?? null), label: `Tỷ lệ kỳ ${previous?.label.slice(0, 2) ?? 'trước'}` },
      ]
    : [
        { value: String(m.today.receiptCount), label: 'Phiếu hôm nay' },
        { value: String(unpaidCount), label: 'Căn cần nhắc' },
        { value: String(remindedCount), label: 'Đã nhắc' },
      ]

  const displayName = user?.fullName || 'Quản trị viên'
  const roleSubtitle = `${user ? ROLE_LABELS[user.role] : isBqt ? 'Ban quản trị' : 'Kế toán'} · BQT BlueMoon`

  // Đợt đang mở đầu tiên; dữ liệu thật có thể chưa có đợt nào.
  const featuredCampaign = campaigns.find((c) => c.open) ?? campaigns[0]

  const upcomingCards = [
    isBqt
      ? {
          icon: TriangleAlert,
          title: 'Xử lý nợ từ 3 kỳ',
          sub: `${overdue.threePlusCount} căn · ${formatShortTrieu(overdue.threePlusSum)}`,
          tintClass: 'bg-[var(--danger-bg)] text-[var(--danger-text)]',
          onClick: () => navigate('/debts?filter=old'),
        }
      : {
          icon: Bell,
          title: `Nhắc nộp kỳ ${period.label}`,
          sub: `${unpaidCount} căn còn thiếu`,
          tintClass: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
          onClick: () => navigate(debtsPath),
        },
    {
      icon: HandHeart,
      title: featuredCampaign ? featuredCampaign.name : 'Đợt đóng góp',
      sub: featuredCampaign
        ? `Kết thúc ${featuredCampaign.toDate.slice(0, 5)}` +
          (featuredCampaign.participatingCount === null
            ? ''
            : ` · ${featuredCampaign.participatingCount}/${totalUnits} căn`)
        : 'Chưa có đợt nào đang mở',
      tintClass: 'bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]',
      onClick: () => navigate('/campaigns'),
    },
    {
      icon: CalendarPlus,
      title: `Sinh phí kỳ ${m.nextPeriod.label}`,
      sub: `${m.nextPeriod.generateOnLabel} · cho các căn đang ở`,
      tintClass: 'bg-[var(--kpi-warning-bg)] text-[var(--kpi-warning-ink)]',
      onClick: () => navigate('/fees'),
    },
    {
      icon: CalendarClock,
      title: `Hạn nộp kỳ ${period.label}`,
      sub: period.dueDateLabel ?? 'Chưa lập phí',
      tintClass: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
      onClick: () => navigate(debtsPath),
    },
  ]

  const listEmptyText = m.loading
    ? 'Đang tải…'
    : isBqt
      ? 'Không có căn nào nợ các kỳ trước.'
      : current.householdsTotal === 0
        ? `Chưa lập phí kỳ ${period.label}.`
        : 'Mọi căn đã nộp đủ kỳ này.'

  return (
    // display: contents để không đổi bố cục của khung trang
    <div ref={rootRef} className="contents">
      <PageHeader title="Tổng quan" subtitle={`Kỳ ${period.label}`} />

      {m.error && <SectionNotice state={{ loading: false, error: m.error, forbidden: false }} />}

      <div className="flex flex-wrap items-start gap-[24px]">
        {/* Cột chính */}
        <div className="flex min-w-0 flex-[999_1_520px] flex-col gap-[20px]">
          {/* Banner */}
          <section {...reveal('up')} className="bg-banner-hero relative flex min-h-[172px] flex-wrap items-center gap-[20px] overflow-hidden rounded-[10px] px-[28px] py-[24px] text-white">
            <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-[8px]">
              <span className="text-[13px] text-[#C9DAF8]">
                {liveMode ? greeting(openedHour) : 'Chào buổi sáng'} · {m.todayLabel}
              </span>
              <h2 className="m-0 text-[24px] leading-[32px] font-semibold text-pretty">
                {m.loading ? 'Đang tải số liệu…' : bannerTitle}
              </h2>
              <p className="m-0 max-w-[440px] text-[14px] leading-[21px] text-[#DCE7FB]">
                {m.loading ? '' : bannerText}
              </p>
              <div className="mt-[6px] flex">
                <button
                  type="button"
                  onClick={() => navigate(isBqt ? '/debts?filter=old' : debtsPath)}
                  className="h-[38px] rounded-[10px] border-0 bg-[#71DDB1] px-[18px] text-[14px] font-semibold text-[#0B2E6E] transition-[background-color] duration-150 hover:bg-[#8BE5C1]"
                >
                  {isBqt || liveMode ? 'Mở Công nợ' : 'Mở Sổ thu'}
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
                      {m.loading ? '…' : k.value}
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
                      {m.loading ? '' : k.sub}
                    </span>
                  </div>
                </div>
              )
            })}
          </section>

          {/* Hàng biểu đồ */}
          <div className="flex flex-wrap gap-[20px]">
            {/* Cột đôi 6 kỳ: phải thu và đã thu */}
            <section {...reveal('right')} className="flex min-w-0 flex-[2_1_340px] flex-col gap-[14px] rounded-[10px] bg-[var(--bg-surface)] px-[20px] py-[18px]">
              <div className="flex flex-wrap items-center justify-between gap-[12px]">
                <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
                  Phải thu và đã thu · 6 kỳ
                </h2>
                <div className="flex gap-[16px] text-[12px] text-[var(--text-secondary)]">
                  <span className="flex items-center gap-[6px]">
                    <span className="h-[10px] w-[10px] rounded-[3px] bg-[var(--chart-mgmt)]" />
                    Phải thu
                  </span>
                  <span className="flex items-center gap-[6px]">
                    <span className="h-[10px] w-[10px] rounded-[3px] bg-[var(--chart-service)]" />
                    Đã thu
                  </span>
                </div>
              </div>

              <div className="flex h-[210px] gap-[10px]">
                <div className="flex w-[44px] flex-col justify-between pb-[24px] text-right text-[11px] text-[var(--text-muted)]">
                  {barTicks.map((t, i) => (
                    <span key={`${t}-${i}`}>{t}</span>
                  ))}
                </div>
                <div className="flex min-w-0 flex-1 gap-[8px]">
                  {barGroups.map((g) => (
                    <div
                      key={g.key}
                      title={g.title}
                      className="flex min-w-0 flex-1 flex-col items-center gap-[8px]"
                    >
                      <div className="flex w-full flex-1 items-end justify-center gap-[5px] border-b border-[var(--line-divider)]">
                        <span
                          className="w-[12px] rounded-t-[6px] rounded-b-[2px] bg-[var(--chart-mgmt)] transition-[height] duration-200"
                          style={{ height: g.heightDue }}
                        />
                        <span
                          className="w-[12px] rounded-t-[6px] rounded-b-[2px] bg-[var(--chart-service)] transition-[height] duration-200"
                          style={{ height: g.heightCollected }}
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
                  {isBqt ? '6 kỳ gần nhất' : `Kỳ ${period.label}`}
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
                    {formatShortTrieu(donutCollected)}
                  </b>
                </div>
                <div className="flex justify-between gap-[8px]">
                  <span className="flex items-center gap-[6px] text-[var(--text-secondary)]">
                    <span className="h-[8px] w-[8px] rounded-full bg-[var(--chart-rem-dot)]" />
                    Còn phải thu
                  </span>
                  <b className="font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatShortTrieu(Math.max(0, donutDue - donutCollected))}
                  </b>
                </div>
              </div>
            </section>
          </div>

          {/* Danh sách */}
          <section {...reveal('up')} className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
            <div className="flex h-[56px] items-center justify-between px-[20px]">
              <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
                {isBqt ? 'Căn nợ lâu nhất' : `Cần nhắc nộp kỳ ${period.label}`}
              </h2>
              <button
                type="button"
                onClick={() => navigate(isBqt ? '/debts?filter=old' : debtsPath)}
                className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
              >
                {isBqt ? 'Mở Công nợ' : `${liveMode ? 'Mở Công nợ' : 'Mở Sổ thu'} · ${unpaidCount} căn`}
              </button>
            </div>

            {(isBqt ? bqtRows.length : remindRows.length) === 0 ? (
              <p className="m-0 border-t border-[var(--line-divider)] px-[20px] py-[22px] text-[14px] text-[var(--text-secondary)]">
                {listEmptyText}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[620px]">
                  {!isBqt
                    ? remindRows.map((h) => {
                        const done = Boolean(m.reminded[h.apartmentCode])
                        const busy = sending === h.apartmentCode
                        return (
                          <div
                            key={h.apartmentCode}
                            className="grid min-h-[58px] grid-cols-[36px_64px_minmax(0,1fr)_130px_96px_84px] items-center gap-[12px] border-t border-[var(--line-divider)] px-[20px] text-[14px]"
                          >
                            <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-[var(--primary-tint)] text-[12px] font-semibold text-[var(--primary-text)]">
                              {getInitials(h.headName)}
                            </span>
                            <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                              {h.apartmentCode}
                            </b>
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-[var(--text-primary)]">{h.headName}</span>
                              <span className="text-[12px] text-[var(--text-secondary)]">
                                {done ? 'Đã nhắc' : 'Chưa nhắc'}
                              </span>
                            </span>
                            <span className="text-right font-semibold text-[var(--text-primary)] tabular-nums">
                              {formatMoney(h.remain)}
                            </span>
                            <span>
                              <StatusBadge pill tone={h.partial ? 'warning' : 'danger'}>
                                {h.partial ? 'Nộp thiếu' : 'Chưa nộp'}
                              </StatusBadge>
                            </span>
                            <button
                              type="button"
                              disabled={done || busy}
                              onClick={() => void handleRemind(h)}
                              className={cn(
                                'h-[34px] rounded-[10px] border bg-[var(--bg-surface)] text-[13px] font-semibold transition-[background-color] duration-150',
                                done || busy
                                  ? 'border-[var(--line-card)] text-[var(--text-muted)]'
                                  : 'border-[var(--primary-border)] text-[var(--primary-text)] hover:bg-[var(--bg-surface-subtle)]',
                              )}
                            >
                              {done ? 'Đã nhắc' : busy ? 'Đang gửi…' : 'Nhắc'}
                            </button>
                          </div>
                        )
                      })
                    : bqtRows.map((h) => {
                        const tone =
                          h.periodCount >= 3 ? 'danger' : h.periodCount === 2 ? 'warning' : 'neutral'
                        return (
                          <div
                            key={h.apartmentCode}
                            className="grid min-h-[58px] grid-cols-[36px_64px_minmax(0,1fr)_130px_96px_84px] items-center gap-[12px] border-t border-[var(--line-divider)] px-[20px] text-[14px]"
                          >
                            <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-[var(--primary-tint)] text-[12px] font-semibold text-[var(--primary-text)]">
                              {getInitials(h.headName)}
                            </span>
                            <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">
                              {h.apartmentCode}
                            </b>
                            <span className="flex min-w-0 flex-col">
                              <span className="truncate text-[var(--text-primary)]">{h.headName}</span>
                              <span className="text-[12px] text-[var(--text-secondary)]">
                                từ kỳ {h.oldestPeriodLabel}
                              </span>
                            </span>
                            <span className="text-right font-semibold text-[var(--text-primary)] tabular-nums">
                              {formatMoney(h.remain)}
                            </span>
                            <span>
                              <StatusBadge pill tone={tone}>
                                {h.periodCount} kỳ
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
            )}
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
                  {m.loading ? '…' : s.value}
                </b>
                <span className="text-[11px] leading-[15px] text-[var(--text-secondary)]">
                  {s.label}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-[12px]">
            <h2 className="m-0 text-[15px] font-semibold text-[var(--text-secondary-strong)]">
              {m.calendar.monthLabel}
            </h2>
            <div className="grid grid-cols-7 gap-[2px]">
              {m.calendar.days.map((d) => (
                <div
                  key={d.key}
                  title={d.title}
                  className={cn(
                    'flex flex-col items-center gap-[8px] rounded-[20px] pt-[10px] pb-[8px]',
                    d.isToday && 'bg-[rgba(113,221,177,.16)]',
                  )}
                >
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">{d.dow}</span>
                  <span
                    className={cn(
                      'text-[15px] tabular-nums',
                      d.isToday
                        ? 'font-bold text-[var(--today-text)]'
                        : 'font-medium text-[var(--text-secondary-strong)]',
                    )}
                  >
                    {d.day}
                  </span>
                  <span
                    className="h-[5px] w-[5px] rounded-full"
                    style={{
                      backgroundColor: d.dot === 'due' ? '#E2574C' : d.dot === 'remind' ? '#1A4EBA' : 'transparent',
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-[14px] text-[11px] text-[var(--text-secondary)]">
              <span className="flex items-center gap-[5px]">
                <span className="h-[6px] w-[6px] rounded-full bg-[#E2574C]" />
                Hạn nộp
              </span>
              {m.calendar.days.some((d) => d.dot === 'remind') && (
                <span className="flex items-center gap-[5px]">
                  <span className="h-[6px] w-[6px] rounded-full bg-[#1A4EBA]" />
                  Nhắc nộp
                </span>
              )}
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

          {asideExtra}
        </aside>
      </div>
    </div>
  )
}
