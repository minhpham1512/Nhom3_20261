import React, { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { cn } from '../../lib/cn'
import { reveal, useReveal } from '../../lib/reveal'
import { BlueMoonLogo } from './BlueMoonLogo'
import {
  DEBT_BY_TOWER,
  DEBT_PREVIEW,
  LEDGER_PREVIEW,
  PAY_TAG,
  PERIOD_STATS,
  RECEIPT_LINES,
  REPORT_LINES,
  ROLES,
  STEPS,
  TICKER,
} from './landingContent'

/* ---------- Kiểu chữ, nút dùng chung trong trang ---------- */

const H2 = 'm-0 text-[clamp(28px,3.4vw,36px)] leading-[1.22] font-semibold text-balance text-[#4D4D4D]'
const BODY = 'm-0 text-[14px] leading-[20px] text-pretty text-[#717171]'
const BTN_PRIMARY =
  'inline-flex h-[48px] items-center gap-[10px] rounded-[4px] border-2 border-[#0671E0] bg-[#0671E0] px-[30px] text-[16px] leading-[20px] text-white no-underline transition-colors duration-300 hover:bg-white hover:text-[#0671E0] hover:no-underline'
const MONO = 'font-mono-code font-semibold text-[#263238]'

const SECTION_LINKS = [
  { href: '#top', label: 'Trang chủ' },
  { href: '#doi-tuong', label: 'Đối tượng' },
  { href: '#tinh-nang', label: 'Tính năng' },
  { href: '#quy-trinh', label: 'Quy trình' },
]

/* ---------- Trang ---------- */

/** Trang giới thiệu công khai ở "/": ai cũng xem được; đã đăng nhập thì nút dẫn thẳng vào hệ thống. */
export const LandingPage: React.FC = () => {
  const rootRef = useRef<HTMLDivElement>(null)
  useReveal(rootRef)
  const { user } = useAuth()
  const entry = user ? { to: '/dashboard', label: 'Vào hệ thống' } : { to: '/login', label: 'Đăng nhập' }

  return (
    <div ref={rootRef} className="bm-landing min-h-screen scroll-smooth bg-white text-[#263238]">
      <LandingHeader entry={entry} />

      <main id="top" className="overflow-x-clip">
        <Hero entry={entry} />
        <Ticker />
        <RolesSection />
        <ReceiptFeature entry={entry} />
        <PeriodStats />
        <DebtFeature entry={entry} />
        <StepsSection />

        <section className="bg-[#F5F7FA]">
          <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-[32px] px-[24px] py-[64px] text-center">
            <h2
              {...reveal('zoom')}
              className="m-0 max-w-[760px] text-[clamp(36px,5vw,64px)] leading-[1.19] font-semibold text-balance text-[#263238]"
            >
              Sẵn sàng cho kỳ thu tiếp theo?
            </h2>
            <div {...reveal('zoom', 150)}>
              <Link to={entry.to} className={cn(BTN_PRIMARY, 'group h-[52px]')}>
                {entry.label}
                <ArrowRight className="h-[22px] w-[22px] transition-transform duration-300 group-hover:translate-x-[4px]" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </div>
  )
}

type Entry = { to: string; label: string }

/* ---------- Header ---------- */

const LandingHeader: React.FC<{ entry: Entry }> = ({ entry }) => {
  const [open, setOpen] = useState(false)

  return (
    <header
      {...reveal('down')}
      className="sticky top-0 z-10 bg-white/95 backdrop-blur-[10px]"
    >
      <div className="relative mx-auto flex min-h-[84px] max-w-[1248px] items-center gap-[24px] px-[24px]">
        <a href="#top" aria-label="BlueMoon · Trang chủ" className="flex items-center no-underline hover:no-underline">
          <BlueMoonLogo size={34} textSize={28} color="#0671E0" />
        </a>

        <nav
          aria-label="Mục lục"
          className="hidden flex-1 items-center justify-center gap-[clamp(16px,2.6vw,50px)] text-[16px] leading-[24px] whitespace-nowrap md:flex"
        >
          {SECTION_LINKS.map((l, i) => (
            <a
              key={l.href}
              href={l.href}
              className={cn(
                'relative text-[#18191F] no-underline transition-colors duration-300 hover:text-[#4CAF4F] hover:no-underline',
                "after:absolute after:right-0 after:bottom-[-6px] after:left-0 after:h-[2px] after:origin-left after:scale-x-0 after:rounded-[2px] after:bg-[#4CAF4F] after:transition-transform after:duration-300 after:content-[''] hover:after:scale-x-100 focus-visible:after:scale-x-100",
                i === 0 && 'font-medium',
              )}
            >
              {l.label}
            </a>
          ))}
        </nav>

        <Link
          to={entry.to}
          className="hidden h-[40px] items-center rounded-[6px] border-2 border-[#004682] bg-[#004682] px-[18px] text-[14px] leading-[20px] font-medium text-white no-underline transition-colors duration-300 hover:bg-white hover:text-[#004682] hover:no-underline md:flex"
        >
          {entry.label}
        </Link>

        <button
          type="button"
          aria-label={open ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={open}
          aria-controls="landing-mobile-nav"
          onClick={() => setOpen((o) => !o)}
          className="relative ml-auto h-[44px] w-[44px] rounded-[6px] border-0 bg-[#F4F4F4] p-0 md:hidden"
        >
          {[15, 21, 27].map((top, i) => (
            <span
              key={top}
              className={cn(
                'absolute left-[11px] h-[2px] w-[22px] rounded-[2px] bg-[#263238] transition-[transform,opacity] duration-300',
                open && i === 0 && 'translate-y-[6px] rotate-45',
                open && i === 1 && 'opacity-0',
                open && i === 2 && '-translate-y-[6px] -rotate-45',
              )}
              style={{ top }}
            />
          ))}
        </button>

        {/* Menu trên điện thoại: trượt từ trái vào dưới thanh header */}
        <nav
          id="landing-mobile-nav"
          aria-label="Mục lục"
          onClick={(e) => (e.target as HTMLElement).closest('a') && setOpen(false)}
          className={cn(
            'absolute top-full right-0 left-0 flex flex-col bg-white px-[24px] pt-[8px] pb-[24px] shadow-[0_16px_24px_rgba(171,190,209,.35)] transition-[transform,visibility] duration-300 md:hidden',
            open ? 'visible translate-x-0' : 'invisible -translate-x-full',
          )}
        >
          {SECTION_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="border-b border-[#F0F0F0] py-[14px] text-[16px] text-[#18191F] no-underline hover:text-[#4CAF4F] hover:no-underline"
            >
              {l.label}
            </a>
          ))}
          <Link
            to={entry.to}
            className="mt-[20px] flex h-[44px] items-center justify-center rounded-[6px] bg-[#004682] text-[14px] font-medium text-white no-underline hover:no-underline"
          >
            {entry.label}
          </Link>
        </nav>
      </div>
    </header>
  )
}

/* ---------- Hero và slider xem trước ---------- */

const Hero: React.FC<{ entry: Entry }> = ({ entry }) => (
  <section className="bg-[#F5F7FA]">
    <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-[clamp(40px,7vw,104px)] px-[24px] py-[clamp(56px,7vw,96px)]">
      <div {...reveal('right')} className="flex min-w-0 flex-[1_1_440px] flex-col gap-[32px]">
        <div className="flex flex-col gap-[16px]">
          <h1 className="m-0 text-[clamp(40px,5.4vw,64px)] leading-[1.19] font-semibold tracking-[-0.01em] text-balance text-[#4D4D4D]">
            Thu phí chung cư <span className="text-[#4CAF4F]">gọn trong một sổ</span>
          </h1>
          <p className="m-0 max-w-[520px] text-[16px] leading-[24px] text-pretty text-[#717171]">
            Lập sổ thu theo kỳ, in phiếu thu, theo dõi công nợ từng căn và xuất báo cáo cho ban quản trị BlueMoon.
          </p>
        </div>
        <div className="flex flex-wrap gap-[16px]">
          <Link to={entry.to} className={cn(BTN_PRIMARY, 'group')}>
            {entry.label}
            <ArrowRight className="h-[22px] w-[22px] transition-transform duration-300 group-hover:translate-x-[4px]" />
          </Link>
          <a
            href="#tinh-nang"
            className="inline-flex h-[48px] items-center rounded-[4px] bg-[#EEF5FC] px-[32px] text-[16px] leading-[20px] text-[#0671E0] no-underline transition-colors duration-300 hover:bg-[#DBEDFF] hover:text-[#0053AD] hover:no-underline"
          >
            Xem tính năng
          </a>
        </div>
      </div>

      <div {...reveal('left')} className="min-w-0 flex-[1_1_420px]">
        <PreviewCarousel />
      </div>
    </div>
  </section>
)

const SLIDE_LABELS = ['Sổ thu', 'Công nợ theo tòa', 'Báo cáo kỳ']
const AUTOPLAY_MS = 3000

/**
 * Ba slide tự chuyển mỗi 3 giây, dừng khi rê chuột hoặc focus vào. Slide thứ 4 là bản sao slide 1:
 * trượt tới đó rồi nhảy tức thì về slide 1 để vòng lặp liền mạch.
 */
const PreviewCarousel: React.FC = () => {
  const [slide, setSlide] = useState(0)
  const [instant, setInstant] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reduced] = useState(() => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const snapRef = useRef<number | undefined>(undefined)
  const [timerKey, setTimerKey] = useState(0)

  useEffect(() => {
    if (reduced || paused) return
    const id = window.setInterval(() => {
      if (!document.hidden) setSlide((s) => (s >= SLIDE_LABELS.length ? s : s + 1))
    }, AUTOPLAY_MS)
    return () => window.clearInterval(id)
  }, [reduced, paused, timerKey])

  // Tới bản sao (slide 4) thì nhảy về slide 1 không hiệu ứng
  useEffect(() => {
    if (slide !== SLIDE_LABELS.length) return
    snapRef.current = window.setTimeout(() => {
      setInstant(true)
      setSlide(0)
    }, 450)
    return () => window.clearTimeout(snapRef.current)
  }, [slide])

  useEffect(() => {
    if (!instant) return
    // Sau một khung hình thì bật lại hiệu ứng trượt cho lần chuyển tiếp theo
    const id = window.requestAnimationFrame(() => setInstant(false))
    return () => window.cancelAnimationFrame(id)
  }, [instant])

  const current = slide % SLIDE_LABELS.length
  const go = (i: number) => {
    window.clearTimeout(snapRef.current)
    setInstant(false)
    setSlide(i)
    setTimerKey((k) => k + 1) // đặt lại đồng hồ tự chuyển
  }

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label="Xem trước BlueMoon"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="flex flex-col gap-[16px]"
    >
      <div className="overflow-hidden rounded-[8px] bg-white shadow-[0_16px_32px_rgba(171,190,209,.3)]">
        <div
          className="flex"
          style={{
            transform: `translateX(${-slide * 100}%)`,
            transition: instant || reduced ? 'none' : 'transform .4s cubic-bezier(.4,0,.2,1)',
          }}
        >
          <Slide index={0} current={current}>
            <LedgerSlide />
          </Slide>
          <Slide index={1} current={current}>
            <DebtSlide active={current === 1} />
          </Slide>
          <Slide index={2} current={current}>
            <ReportSlide active={current === 2} />
          </Slide>
          <div aria-hidden="true" className="min-w-0 flex-[0_0_100%]">
            <LedgerSlide />
          </div>
        </div>
      </div>

      <div className="flex justify-center gap-[4px]">
        {SLIDE_LABELS.map((label, i) => (
          <button
            key={label}
            type="button"
            aria-label={`Xem trang ${i + 1}`}
            aria-current={i === current ? 'true' : undefined}
            onClick={() => go(i)}
            className="group flex h-[24px] min-w-[24px] items-center justify-center border-0 bg-transparent px-[4px]"
          >
            <span
              className="block h-[8px] rounded-full transition-[width,background-color,opacity] duration-300 group-hover:opacity-70"
              style={{ width: i === current ? 24 : 8, background: i === current ? '#0671E0' : '#7D91A6' }}
            />
          </button>
        ))}
      </div>
    </div>
  )
}

const Slide: React.FC<{ index: number; current: number; children: ReactNode }> = ({ index, current, children }) => (
  <div
    role="group"
    aria-roledescription="slide"
    aria-label={`${index + 1} / ${SLIDE_LABELS.length} · ${SLIDE_LABELS[index]}`}
    aria-hidden={index !== current}
    className="flex min-w-0 flex-[0_0_100%] flex-col"
  >
    {children}
  </div>
)

const SlideHeader: React.FC<{ title: string; sub: string; badge: string; badgeClass: string }> = ({
  title,
  sub,
  badge,
  badgeClass,
}) => (
  <div className="flex items-center justify-between gap-[12px] border-b border-[#F0F0F0] px-[20px] py-[16px]">
    <div className="flex flex-col gap-[2px]">
      <b className="text-[16px] font-semibold text-[#263238]">{title}</b>
      <span className="text-[12px] leading-[16px] text-[#717171]">{sub}</span>
    </div>
    <span className={cn('inline-flex h-[26px] items-center rounded-[4px] px-[10px] text-[12px] font-semibold whitespace-nowrap', badgeClass)}>
      {badge}
    </span>
  </div>
)

const Bar: React.FC<{ pct: number; color: string; height?: number; animate?: boolean }> = ({
  pct,
  color,
  height = 8,
  animate,
}) => (
  <div className="overflow-hidden rounded-full bg-[#F0F0F0]" style={{ height }}>
    <div
      className={cn('h-full rounded-full', animate && 'transition-[width] delay-150 duration-700 ease-[cubic-bezier(.2,.7,.2,1)]')}
      style={{ width: `${pct}%`, background: color }}
    />
  </div>
)

const LedgerSlide: React.FC = () => (
  <>
    <SlideHeader title="Sổ thu · Kỳ 11/2026" sub="Hạn nộp 15/11" badge="72% đã thu" badgeClass="bg-[#E8F5E9] text-[#2E7D31]" />
    {LEDGER_PREVIEW.map((r) => (
      <div
        key={r.apt}
        className="grid min-h-[52px] grid-cols-[64px_minmax(0,1fr)_auto_auto] items-center gap-[12px] border-t border-[#F5F5F5] px-[20px] text-[14px] leading-[20px]"
      >
        <b className={cn(MONO, 'text-[13px]')}>{r.apt}</b>
        <span className="truncate text-[#717171]">{r.head}</span>
        <span className="text-right font-semibold text-[#263238]">{r.amount}</span>
        <span className={cn('inline-flex h-[22px] items-center rounded-[4px] px-[8px] text-[12px] font-semibold', PAY_TAG[r.tag].className)}>
          {PAY_TAG[r.tag].label}
        </span>
      </div>
    ))}
  </>
)

/** Thanh tiến độ chỉ chạy lên khi slide đang hiện, để người xem thấy hiệu ứng mỗi lần chuyển tới. */
const DebtSlide: React.FC<{ active: boolean }> = ({ active }) => (
  <>
    <SlideHeader
      title="Công nợ theo tòa"
      sub="89 hộ chưa nộp đủ kỳ 11"
      badge="160,5 tr ₫ còn nợ"
      badgeClass="bg-[#FDECEA] text-[#C62828]"
    />
    <div className="flex flex-1 flex-col justify-center gap-[24px] p-[20px]">
      {DEBT_BY_TOWER.map((t) => (
        <div key={t.tower} className="flex flex-col gap-[8px]">
          <div className="flex justify-between gap-[12px] text-[14px] leading-[20px]">
            <span className="font-semibold text-[#263238]">
              {t.tower} <span className="font-normal text-[#717171]">· {t.households} hộ</span>
            </span>
            <b className="font-semibold text-[#263238]">{t.amount}</b>
          </div>
          <Bar pct={active ? t.pct : 0} color="#E53835" animate />
        </div>
      ))}
    </div>
  </>
)

const ReportSlide: React.FC<{ active: boolean }> = ({ active }) => (
  <>
    <SlideHeader
      title="Báo cáo kỳ 11/2026"
      sub="Sẵn sàng gửi ban quản trị"
      badge="1.240 phiếu"
      badgeClass="bg-[#EEF5FC] text-[#0053AD]"
    />
    <div className="flex flex-1 flex-col justify-center gap-[20px] p-[20px]">
      <div className="flex flex-col gap-[10px]">
        <span className="text-[12px] leading-[16px] text-[#717171]">Đã thu</span>
        <div className="flex flex-wrap items-baseline gap-[8px]">
          <b className="text-[28px] leading-[36px] font-bold text-[#263238]">412,6 tr ₫</b>
          <span className="text-[14px] text-[#717171]">/ 573,1 tr ₫ phải thu</span>
        </div>
        <Bar pct={active ? 72 : 0} color="#4CAF4F" animate />
      </div>
      <div className="flex flex-col text-[14px] leading-[20px]">
        {REPORT_LINES.map((l) => (
          <div key={l.label} className="flex justify-between gap-[12px] border-t border-[#F0F0F0] py-[10px]">
            <span className="text-[#717171]">{l.label}</span>
            <span className="font-semibold text-[#263238]">{l.amount}</span>
          </div>
        ))}
      </div>
    </div>
  </>
)

/* ---------- Dải phiếu thu vừa lập ---------- */

const TickerItems: React.FC = () => (
  <div className="flex">
    {TICKER.map((t) => (
      <span key={t.apt} className="mr-[48px] inline-flex items-center gap-[10px] text-[14px] leading-[20px] whitespace-nowrap text-[#717171]">
        <span className="h-[8px] w-[8px] rounded-full bg-[#4CAF4F]" />
        <b className={cn(MONO, 'text-[13px]')}>{t.apt}</b>
        {t.what}
        <b className="font-semibold text-[#263238]">{t.amount}</b>
      </span>
    ))}
  </div>
)

const Ticker: React.FC = () => (
  <section aria-label="Phiếu thu vừa lập" className="border-b border-[#EEF1F4] bg-white">
    <div className="bm-marquee py-[18px]">
      {/* Hai bản giống nhau nối tiếp: chạy hết một bản thì quay về đầu mà không thấy chỗ nối */}
      <div className="bm-marquee-track">
        <TickerItems />
        <div aria-hidden="true">
          <TickerItems />
        </div>
      </div>
    </div>
  </section>
)

/* ---------- Đối tượng sử dụng ---------- */

const RolesSection: React.FC = () => (
  <section
    id="doi-tuong"
    className="mx-auto flex max-w-[1200px] scroll-mt-[84px] flex-col items-center gap-[32px] px-[24px] py-[clamp(64px,8vw,96px)]"
  >
    <div {...reveal('up')} className="flex flex-col items-center gap-[8px] text-center">
      <h2 className={cn(H2, 'max-w-[560px]')}>Quản lý toàn bộ việc thu phí trong một hệ thống</h2>
      <p className="m-0 text-[16px] leading-[24px] text-[#717171]">BlueMoon dành cho ai?</p>
    </div>
    <div className="grid self-stretch grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-[32px]">
      {ROLES.map((r, i) => {
        const Icon = r.icon
        return (
          <article
            key={r.title}
            {...reveal('flip', i * 120)}
            className="flex flex-col items-center gap-[16px] rounded-[8px] bg-white px-[32px] pt-[24px] pb-[32px] text-center shadow-[0_2px_4px_rgba(171,190,209,.2)] transition-shadow duration-300 hover:shadow-[0_16px_32px_rgba(171,190,209,.3)]"
          >
            <span className="relative flex h-[56px] w-[65px] items-center justify-center">
              <span className={cn('absolute right-0 bottom-0 h-[49px] w-[50px] rounded-[5px_10px_5px_18px]', r.blob)} />
              <Icon className="relative h-[36px] w-[36px] text-[#263238]" />
            </span>
            <h3 className="m-0 text-[28px] leading-[36px] font-bold text-[#4D4D4D]">{r.title}</h3>
            <p className={BODY}>{r.body}</p>
          </article>
        )
      })}
    </div>
  </section>
)

/* ---------- Tính năng: phiếu thu ---------- */

const ReceiptFeature: React.FC<{ entry: Entry }> = ({ entry }) => (
  <section
    id="tinh-nang"
    className="mx-auto flex max-w-[1200px] scroll-mt-[84px] flex-wrap items-center gap-[clamp(40px,6vw,80px)] px-[24px] pb-[clamp(64px,8vw,96px)]"
  >
    <div {...reveal('right')} aria-label="Xem trước phiếu thu" className="flex min-w-0 flex-[1_1_380px] justify-center">
      <div className="flex w-full max-w-[400px] flex-col gap-[16px] rounded-[8px] bg-white p-[28px] shadow-[0_8px_16px_rgba(171,190,209,.4)]">
        <div className="flex items-center justify-between gap-[12px]">
          <b className="text-[20px] leading-[28px] font-semibold text-[#263238]">Phiếu thu</b>
          <span className="font-mono-code text-[13px] font-semibold text-[#89939E]">PT-2611-0142</span>
        </div>
        {RECEIPT_LINES.map((l) => (
          <div key={l.label} className="flex justify-between gap-[12px] border-b border-[#F0F0F0] pb-[12px] text-[14px] leading-[20px]">
            <span className="text-[#717171]">{l.label}</span>
            <span className="font-medium text-[#263238]">{l.value}</span>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-[12px]">
          <span className="text-[16px] font-semibold text-[#263238]">Tổng cộng</span>
          <b className="text-[28px] leading-[36px] font-bold text-[#4CAF4F]">1.860.000 ₫</b>
        </div>
      </div>
    </div>
    <div {...reveal('left')} className="flex min-w-0 flex-[1_1_440px] flex-col gap-[32px]">
      <div className="flex flex-col gap-[16px]">
        <h2 className={H2}>Lập phiếu thu chỉ trong vài giây</h2>
        <p className={BODY}>
          Khi cư dân nộp tiền mặt hoặc chuyển khoản, kế toán chọn căn hộ, hệ thống tự điền các khoản còn nợ của kỳ.
          Phiếu đã lập không sửa trực tiếp — huỷ phiếu luôn kèm lý do để đối soát cuối kỳ.
        </p>
      </div>
      <Link to={entry.to} className={cn(BTN_PRIMARY, 'self-start')}>
        {entry.label}
      </Link>
    </div>
  </section>
)

/* ---------- Số liệu một kỳ ---------- */

const PeriodStats: React.FC = () => (
  <section className="bg-[#F5F7FA]">
    <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-[40px] px-[24px] py-[64px]">
      <div {...reveal('right')} className="flex flex-[1_1_360px] flex-col gap-[8px]">
        <h2 className={cn(H2, 'max-w-[420px]')}>
          Một kỳ thu tại <span className="text-[#4CAF4F]">BlueMoon</span>
        </h2>
        <p className="m-0 text-[18px] leading-[28px] text-[#18191F]">Ví dụ số liệu một kỳ thu trên hệ thống</p>
      </div>
      <div {...reveal('zoom')} className="grid flex-[1_1_440px] grid-cols-2 gap-x-[30px] gap-y-[32px]">
        {PERIOD_STATS.map((s) => {
          const Icon = s.icon
          return (
            <div key={s.label} className="flex items-center gap-[16px]">
              <Icon className="h-[40px] w-[40px] shrink-0 text-[#4CAF4F]" />
              <div className="flex flex-col">
                <b className="text-[28px] leading-[36px] font-bold text-[#4D4D4D]">{s.value}</b>
                <span className="text-[16px] leading-[24px] text-[#717171]">{s.label}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  </section>
)

/* ---------- Tính năng: công nợ ---------- */

const DebtFeature: React.FC<{ entry: Entry }> = ({ entry }) => (
  <section className="mx-auto flex max-w-[1200px] flex-wrap-reverse items-center gap-[clamp(40px,6vw,80px)] px-[24px] py-[clamp(64px,8vw,96px)]">
    <div {...reveal('right')} className="flex min-w-0 flex-[1_1_440px] flex-col gap-[32px]">
      <div className="flex flex-col gap-[16px]">
        <h2 className={H2}>Biết ngay căn nào còn nợ, nợ từ kỳ nào</h2>
        <p className={BODY}>
          Công nợ cập nhật theo từng phiếu thu. Lọc theo tòa, theo khoản hoặc số kỳ nợ, rồi gửi nhắc nộp cho đúng những
          hộ cần nhắc. Cuối kỳ, số dư tự chuyển sang kỳ sau.
        </p>
      </div>
      <Link to={entry.to} className={cn(BTN_PRIMARY, 'self-start')}>
        {entry.label}
      </Link>
    </div>
    <div {...reveal('left')} aria-label="Xem trước công nợ" className="flex min-w-0 flex-[1_1_380px] flex-col gap-[12px]">
      {DEBT_PREVIEW.map((d) => (
        <div
          key={d.apt}
          className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-[16px] rounded-[8px] bg-white px-[20px] py-[16px] shadow-[0_6px_12px_rgba(171,190,209,.3)]"
        >
          <b className={cn(MONO, 'text-[14px]')}>{d.apt}</b>
          <div className="flex min-w-0 flex-col gap-[6px]">
            <span className="text-[14px] leading-[20px] text-[#717171]">{d.note}</span>
            <Bar pct={d.pct} color={d.color} height={6} />
          </div>
          <b className="text-[16px] font-semibold" style={{ color: d.color }}>
            {d.amount}
          </b>
        </div>
      ))}
    </div>
  </section>
)

/* ---------- Quy trình ---------- */

const StepsSection: React.FC = () => (
  <section
    id="quy-trinh"
    className="mx-auto flex max-w-[1200px] scroll-mt-[84px] flex-col items-center gap-[32px] px-[24px] pb-[clamp(64px,8vw,96px)]"
  >
    <div {...reveal('up')} className="flex flex-col items-center gap-[8px] text-center">
      <h2 className={H2}>Ba bước mỗi kỳ thu</h2>
      <p className="m-0 max-w-[560px] text-[16px] leading-[24px] text-pretty text-[#717171]">
        Từ lúc mở kỳ đến khi trình báo cáo cho ban quản trị.
      </p>
    </div>
    <ol className="m-0 grid list-none self-stretch grid-cols-[repeat(auto-fit,minmax(min(100%,280px),1fr))] gap-[24px] p-0">
      {STEPS.map((s, i) => {
        const Icon = s.icon
        return (
          <li key={s.n} {...reveal('flip', i * 120)} className="flex flex-col gap-[16px] rounded-[8px] bg-[#F5F7FA] p-[32px]">
            <span className="flex h-[48px] w-[48px] items-center justify-center rounded-[8px] bg-[#E8F5E9]">
              <Icon className="h-[24px] w-[24px] text-[#4CAF4F]" />
            </span>
            <h3 className="m-0 text-[20px] leading-[28px] font-semibold text-[#4D4D4D]">{s.title}</h3>
            <p className={BODY}>{s.body}</p>
            <span className="text-[16px] leading-[24px] font-semibold text-[#4CAF4F]">{s.n}</span>
          </li>
        )
      })}
    </ol>
  </section>
)

/* ---------- Footer ---------- */

const FOOTER_LINK = 'text-[#F5F7FA] no-underline transition-colors duration-300 hover:text-[#4CAF4F] hover:no-underline'

const LandingFooter: React.FC = () => (
  <footer className="overflow-x-clip bg-[#263238] text-[#F5F7FA]">
    <div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-[125px] gap-y-[48px] px-[24px] py-[64px]">
      <div {...reveal('drop')} className="flex flex-[1_1_280px] flex-col gap-[40px]">
        <div role="img" aria-label="BlueMoon" className="flex">
          <BlueMoonLogo size={40} textSize={34} color="#8DB6FF" />
        </div>
        <div className="flex flex-col gap-[8px] text-[14px] leading-[20px]">
          <span>Copyright © 2026 BlueMoon</span>
          <span>Nhóm 3 · Đồ án 20261</span>
        </div>
      </div>
      <div className="grid flex-[2_1_520px] grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-[30px]">
        <div {...reveal('drop', 100)} className="flex flex-col gap-[24px]">
          <b className="text-[20px] leading-[28px] font-semibold text-white">Hệ thống</b>
          <div className="flex flex-col gap-[12px] text-[14px] leading-[20px]">
            <a href="#tinh-nang" className={FOOTER_LINK}>
              Tính năng
            </a>
            <a href="#doi-tuong" className={FOOTER_LINK}>
              Vai trò
            </a>
            <a href="#quy-trinh" className={FOOTER_LINK}>
              Quy trình
            </a>
          </div>
        </div>
        <div {...reveal('drop', 200)} className="flex flex-col gap-[24px]">
          <b className="text-[20px] leading-[28px] font-semibold text-white">Tài khoản</b>
          <div className="flex flex-col gap-[12px] text-[14px] leading-[20px]">
            <Link to="/login" className={FOOTER_LINK}>
              Đăng nhập
            </Link>
            <span className="text-[#B0BEC5]">Tài khoản do quản trị viên cấp; quên mật khẩu thì liên hệ quản trị viên để cấp lại.</span>
          </div>
        </div>
      </div>
    </div>
  </footer>
)
