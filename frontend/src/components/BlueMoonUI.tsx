import React, { useEffect, type ComponentType, type ReactNode } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '../lib/cn'

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info'

const BADGE_CLASSES: Record<BadgeTone, string> = {
  success: 'bg-[var(--success-bg)] text-[var(--success-text)]',
  warning: 'bg-[var(--warning-bg)] text-[var(--warning-text)]',
  danger: 'bg-[var(--danger-bg)] text-[var(--danger-text)]',
  neutral: 'bg-[var(--bg-segmented)] text-[var(--text-secondary-strong)]',
  info: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
}

export const StatusBadge: React.FC<{
  tone: BadgeTone
  children: ReactNode
  pill?: boolean
  className?: string
}> = ({ tone, children, pill = false, className }) => (
  <span
    className={cn(
      'inline-flex items-center font-semibold whitespace-nowrap',
      pill ? 'h-[24px] rounded-full px-[9px] text-[12px]' : 'h-[22px] rounded-[6px] px-[7px] text-[12px]',
      BADGE_CLASSES[tone],
      className,
    )}
  >
    {children}
  </span>
)

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  count?: number
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  variant = 'default',
}: {
  ariaLabel: string
  options: SegmentedOption<T>[]
  value: T
  onChange: (next: T) => void
  variant?: 'default' | 'role'
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-[2px] rounded-[10px] p-[3px]',
        variant === 'role' ? 'bg-[var(--bg-role-segmented)]' : 'bg-[var(--bg-segmented)]',
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              'inline-flex items-center gap-[6px] rounded-[8px] text-[13px] font-semibold whitespace-nowrap transition-[background-color] duration-150',
              variant === 'role' ? 'h-[32px] px-[14px]' : 'h-[30px] px-[10px]',
              active
                ? 'bg-[var(--bg-segmented-active)] text-[var(--text-primary)] shadow-[var(--shadow-segmented)]'
                : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">{opt.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export const SearchInput: React.FC<{
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel: string
  className?: string
}> = ({ value, onChange, placeholder = 'Tìm kiếm…', ariaLabel, className }) => (
  <label
    className={cn(
      'flex h-[34px] w-full items-center gap-[8px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[10px] sm:w-[260px]',
      className,
    )}
  >
    <Search className="h-[15px] w-[15px] shrink-0 text-[var(--text-muted)]" />
    <input
      type="text"
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[var(--text-primary)] outline-none"
    />
  </label>
)

export interface PageAction {
  label: string
  onClick: () => void
  primary?: boolean
  disabled?: boolean
}

export const PageHeader: React.FC<{
  title: string
  subtitle?: string
  breadcrumb?: { parentLabel: string; onBack: () => void; currentLabel: string }
  actions?: PageAction[]
  rightExtra?: ReactNode
}> = ({ title, subtitle, breadcrumb, actions = [], rightExtra }) => (
  <>
    {breadcrumb && (
      <nav aria-label="Đường dẫn" className="flex items-center gap-[6px] text-[13px] text-[var(--text-secondary)]">
        <button
          type="button"
          onClick={breadcrumb.onBack}
          className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
        >
          {breadcrumb.parentLabel}
        </button>
        <span>/</span>
        <span aria-current="page">{breadcrumb.currentLabel}</span>
      </nav>
    )}

    <div className="flex flex-wrap items-center justify-between gap-[12px]">
      <div className="flex flex-wrap items-baseline gap-x-[12px] gap-y-[4px]">
        <h1 className="m-0 text-[24px] leading-[32px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle && <span className="text-[14px] text-[var(--text-secondary)]">{subtitle}</span>}
      </div>

      {(rightExtra || actions.length > 0) && (
        <div className="flex flex-wrap items-center gap-[8px]">
          {rightExtra}
          {actions.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={act.onClick}
              disabled={act.disabled}
              className={cn(
                'inline-flex h-[36px] items-center gap-[7px] rounded-[10px] border px-[14px] text-[14px] font-semibold transition-[background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-60',
                act.primary
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-white hover:bg-[var(--primary-hover)]'
                  : 'border-[var(--line-input)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]',
              )}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  </>
)

export type KpiTone = 'primary' | 'success' | 'warning' | 'danger'

export interface KpiCardItem {
  label: string
  value: string
  sub: string
  icon: ComponentType<{ className?: string }>
  tone: KpiTone
  valueTone?: 'default' | 'danger' | 'success' | 'warning'
  subTone?: 'default' | 'success' | 'danger'
}

const KPI_TINTS: Record<KpiTone, string> = {
  primary: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
  success: 'bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]',
  warning: 'bg-[var(--kpi-warning-bg)] text-[var(--kpi-warning-ink)]',
  danger: 'bg-[var(--danger-bg)] text-[var(--danger-text)]',
}

export const KpiStrip: React.FC<{ items: KpiCardItem[] }> = ({ items }) => (
  <section
    aria-label="Chỉ số"
    className="grid grid-cols-[repeat(auto-fit,minmax(210px,1fr))] gap-[16px]"
  >
    {items.map((item) => {
      const Icon = item.icon
      return (
        <div
          key={item.label}
          className="flex min-w-0 items-center gap-[14px] rounded-[10px] bg-[var(--bg-surface)] p-[18px]"
        >
          <span
            className={cn(
              'flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full',
              KPI_TINTS[item.tone],
            )}
          >
            <Icon className="h-[20px] w-[20px]" />
          </span>
          <div className="flex min-w-0 flex-col gap-[2px]">
            <span className="text-[13px] text-[var(--text-secondary)]">{item.label}</span>
            <span
              className={cn(
                'text-[20px] leading-tight font-semibold whitespace-nowrap tabular-nums',
                item.valueTone === 'danger'
                  ? 'text-[var(--danger-text)]'
                  : item.valueTone === 'success'
                    ? 'text-[var(--success-text)]'
                    : item.valueTone === 'warning'
                      ? 'text-[var(--warning-text)]'
                      : 'text-[var(--text-primary)]',
              )}
            >
              {item.value}
            </span>
            <span
              className={cn(
                'truncate text-[12px]',
                item.subTone === 'success'
                  ? 'text-[var(--success-text)]'
                  : item.subTone === 'danger'
                    ? 'text-[var(--danger-text)]'
                    : 'text-[var(--text-secondary)]',
              )}
            >
              {item.sub}
            </span>
          </div>
        </div>
      )
    })}
  </section>
)

export const ToastNotification: React.FC<{ message: string | null }> = ({ message }) => {
  if (!message) return null
  return (
    <div
      role="status"
      className="fixed bottom-[24px] left-1/2 z-60 -translate-x-1/2 rounded-[10px] bg-[var(--toast-bg)] px-[16px] py-[10px] text-[14px] font-medium text-[var(--toast-text)] shadow-[var(--shadow-toast)]"
    >
      {message}
    </div>
  )
}

/** Dòng thông báo trong thẻ khi đang tải, lỗi, không có quyền hoặc chưa có dữ liệu. */
export const SectionNotice: React.FC<{
  state?: { loading: boolean; error: string | null; forbidden: boolean }
  forbiddenText?: string
  empty?: boolean
  emptyText?: string
}> = ({ state, forbiddenText, empty, emptyText = 'Chưa có dữ liệu.' }) => {
  const text = state?.forbidden
    ? forbiddenText
    : state?.loading
      ? 'Đang tải…'
      : state?.error
        ? state.error
        : empty
          ? emptyText
          : null
  if (!text) return null
  return (
    <p
      role={state?.error ? 'alert' : 'status'}
      className={cn(
        'm-0 px-[18px] py-[28px] text-center text-[14px]',
        state?.error && !state.forbidden ? 'text-[var(--danger-text)]' : 'text-[var(--text-secondary)]',
      )}
    >
      {text}
    </p>
  )
}

/** Vòng xoay nhỏ trong khung nội dung khi file JS của trang đang tải. */
export const PageLoading: React.FC = () => (
  <div className="flex h-[240px] items-center justify-center" role="status" aria-label="Đang tải trang">
    <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-[var(--primary)] border-t-transparent" />
  </div>
)

/** Ngăn kéo bên phải: lớp phủ, tiêu đề, nút đóng, phím Esc. Nội dung tự lo phần thân và chân. */
export const DrawerShell: React.FC<{
  kicker: string
  title: string
  onClose: () => void
  children: ReactNode
}> = ({ kicker, title, onClose, children }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <>
      <div onClick={onClose} aria-hidden="true" className="fixed inset-0 z-40 bg-[rgba(20,24,31,.28)]" />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="fixed top-0 right-0 bottom-0 z-41 flex w-[min(440px,100%)] flex-col rounded-l-[16px] bg-[var(--bg-surface)] shadow-[var(--shadow-drawer)]"
      >
        <div className="flex h-[56px] shrink-0 items-center justify-between gap-[12px] border-b border-[var(--line-divider)] pr-[12px] pl-[20px]">
          <div className="flex min-w-0 items-baseline gap-[8px]">
            <span className="text-[12px] font-semibold tracking-[0.05em] uppercase text-[var(--text-secondary)]">
              {kicker}
            </span>
            <h2 className="m-0 truncate text-[16px] font-bold text-[var(--text-primary)]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border-0 bg-transparent text-[var(--text-secondary-strong)] hover:bg-[var(--bg-surface-button-hover)]"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
        </div>

        {children}
      </aside>
    </>
  )
}

/** Chân ngăn kéo: nút Hủy và nút chính. */
export const DrawerFooter: React.FC<{
  onCancel: () => void
  primaryLabel: string
  onPrimary: () => void
  disabled?: boolean
  danger?: boolean
}> = ({ onCancel, primaryLabel, onPrimary, disabled, danger }) => (
  <div className="flex shrink-0 gap-[8px] border-t border-[var(--line-divider)] px-[20px] py-[14px]">
    <button
      type="button"
      onClick={onCancel}
      className="h-[42px] rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[14px] text-[14px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
    >
      Hủy
    </button>
    <button
      type="button"
      disabled={disabled}
      onClick={onPrimary}
      className={cn(
        'h-[42px] flex-1 rounded-[10px] border-0 text-[15px] font-semibold text-white',
        disabled
          ? 'cursor-not-allowed bg-[var(--primary-disabled)]'
          : danger
            ? 'bg-[var(--danger-text)] hover:opacity-90'
            : 'bg-[var(--primary)] hover:bg-[var(--primary-hover)]',
      )}
    >
      {primaryLabel}
    </button>
  </div>
)
