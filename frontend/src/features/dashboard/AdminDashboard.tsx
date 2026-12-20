import React, { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { House, KeyRound, Lock, Percent, ShieldCheck, UserCheck, Users } from 'lucide-react'
import type { UserRole } from '@shared'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon, type ComputedAccountRow } from '../bluemoon/useBlueMoon'
import { ROLE_LABELS } from '../bluemoon/seed'
import { formatShortTrieu, getInitials } from '../bluemoon/format'
import { useLoadable } from '../households/householdsApi'
import { reportsApi } from '../reports/reportsApi'
import { KpiStrip, PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { reveal, useReveal } from '../../lib/reveal'

const ROLE_ORDER: UserRole[] = ['ADMIN', 'KE_TOAN', 'CAN_BO_CU_DAN', 'TRUONG_BQT', 'CU_DAN']

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Kỳ thu của tháng hiện tại theo giờ máy: từ ngày 01 đến hôm nay. */
function currentPeriod() {
  const now = new Date()
  const ym = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}`
  return {
    key: ym,
    label: `${pad2(now.getMonth() + 1)}/${now.getFullYear()}`,
    from: `${ym}-01`,
    to: `${ym}-${pad2(now.getDate())}`,
  }
}

/** Lý do một tài khoản cần Admin để ý; rỗng nghĩa là bình thường. */
function attentionReasons(a: ComputedAccountRow): { label: string; tone: 'danger' | 'warning' | 'neutral' }[] {
  const reasons: { label: string; tone: 'danger' | 'warning' | 'neutral' }[] = []
  if (a.effectiveStatus === 'I') reasons.push({ label: 'Đã tắt', tone: 'neutral' })
  if (a.effectiveStatus === 'L') reasons.push({ label: 'Tạm khóa', tone: 'danger' })
  if (a.mustChangePassword) reasons.push({ label: 'Chưa đổi mật khẩu tạm', tone: 'warning' })
  return reasons
}

/**
 * Tổng quan của Admin: quản trị tài khoản là chính.
 * Số liệu tài chính và cư dân chỉ để xem, không có nút thu tiền hay nhắc nộp.
 */
export const AdminDashboard: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  useReveal(rootRef)
  const {
    accounts,
    liveMode,
    liveStatus,
    openAccountDrawer,
    householdTotals,
    households,
    dueCurrentPeriod,
    paidCurrentPeriod,
  } = useBlueMoon()

  const period = currentPeriod()
  // Dữ liệu thật: hỏi /api/stats cho kỳ hiện tại. Chế độ demo: dùng số liệu mẫu.
  const stats = useLoadable(liveMode ? `admin-stats-${period.key}` : null, () =>
    reportsApi.getStats({ periodType: 'MONTH', from: period.from, to: period.to }),
  )

  const total = accounts.length
  const active = accounts.filter((a) => a.effectiveStatus === 'A').length
  const blocked = accounts.filter((a) => a.effectiveStatus !== 'A').length
  const pendingPassword = accounts.filter((a) => a.mustChangePassword).length
  const attention = accounts
    .map((a) => ({ account: a, reasons: attentionReasons(a) }))
    .filter((x) => x.reasons.length > 0)

  const byRole = ROLE_ORDER.map((role) => ({
    role,
    count: accounts.filter((a) => a.role === role).length,
  }))
  const maxRoleCount = Math.max(1, ...byRole.map((r) => r.count))

  const householdCount = liveMode ? (householdTotals?.count ?? null) : households.length
  const due = liveMode ? (stats.data?.totals?.amountDue ?? null) : dueCurrentPeriod
  const collected = liveMode ? (stats.data?.totals?.amountCollected ?? null) : paidCurrentPeriod
  const collectionText =
    due === null || collected === null
      ? stats.loading
        ? 'Đang tải…'
        : '—'
      : due === 0
        ? 'Chưa lập phí'
        : `${Math.round((collected / due) * 100)}%`

  return (
    <div ref={rootRef} className="contents">
      <PageHeader
        title="Tổng quan"
        subtitle={`Quản trị hệ thống · ${user?.fullName ?? 'Quản trị viên'}`}
        actions={[
          { label: 'Mở danh sách tài khoản', onClick: () => navigate('/users') },
          { label: 'Tạo tài khoản', primary: true, onClick: openAccountDrawer },
        ]}
      />

      {liveMode && (
        <SectionNotice
          state={liveStatus.accounts}
          forbiddenText="Tài khoản này không có quyền xem danh sách tài khoản."
          empty={total === 0}
          emptyText="Chưa có tài khoản nào."
        />
      )}

      <div {...reveal('up')}>
        <KpiStrip
          items={[
            { label: 'Tổng tài khoản', value: String(total), sub: 'mọi vai trò', icon: Users, tone: 'primary' },
            {
              label: 'Đang hoạt động',
              value: String(active),
              sub: total ? `${Math.round((active / total) * 100)}% tài khoản` : '—',
              icon: UserCheck,
              tone: 'success',
              valueTone: 'success',
            },
            {
              label: 'Đã tắt / tạm khóa',
              value: String(blocked),
              sub: blocked ? 'không đăng nhập được' : 'không có',
              icon: Lock,
              tone: 'danger',
              valueTone: blocked ? 'danger' : 'default',
            },
            {
              label: 'Chưa đổi mật khẩu tạm',
              value: String(pendingPassword),
              sub: pendingPassword ? 'phải đổi ở lần đăng nhập tới' : 'không có',
              icon: KeyRound,
              tone: 'warning',
              valueTone: pendingPassword ? 'warning' : 'default',
            },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-start gap-[24px]">
        {/* Cột chính: tài khoản cần chú ý */}
        <section
          {...reveal('up', 80)}
          className="flex min-w-0 flex-[999_1_520px] flex-col overflow-hidden rounded-[10px] bg-[var(--bg-surface)]"
        >
          <div className="flex h-[56px] items-center justify-between px-[20px]">
            <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">Tài khoản cần chú ý</h2>
            <button
              type="button"
              onClick={() => navigate('/users')}
              className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
            >
              Mở Tài khoản
            </button>
          </div>

          {attention.length === 0 ? (
            <p className="m-0 border-t border-[var(--line-divider)] px-[20px] py-[22px] text-[14px] text-[var(--text-secondary)]">
              Mọi tài khoản đều đang hoạt động bình thường.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[560px]">
                {attention.map(({ account: a, reasons }) => (
                  <div
                    key={a.id}
                    className="flex min-h-[58px] items-center gap-[12px] border-t border-[var(--line-divider)] px-[20px] py-[10px] text-[14px]"
                  >
                    <span className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[var(--primary-tint)] text-[12px] font-semibold text-[var(--primary-text)]">
                      {getInitials(a.fullName)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[var(--text-primary)]">{a.fullName}</span>
                      <span className="font-mono-code truncate text-[12px] text-[var(--text-secondary)]">
                        {a.username}
                      </span>
                    </span>
                    <span className="w-[130px] shrink-0 text-[13px] text-[var(--text-secondary-strong)]">
                      {ROLE_LABELS[a.role]}
                    </span>
                    <span className="flex shrink-0 flex-wrap justify-end gap-[6px]">
                      {reasons.map((r) => (
                        <StatusBadge key={r.label} pill tone={r.tone}>
                          {r.label}
                        </StatusBadge>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Cột phải: theo vai trò + tình hình chung (chỉ xem) */}
        <aside
          {...reveal('left', 150)}
          aria-label="Phân bổ vai trò và tình hình chung"
          className="flex min-w-0 flex-[1_1_280px] flex-col gap-[22px] rounded-[13px] bg-[var(--bg-surface)] px-[20px] py-[24px]"
        >
          <div className="flex flex-col gap-[12px]">
            <h2 className="m-0 flex items-center gap-[8px] text-[15px] font-semibold text-[var(--text-secondary-strong)]">
              <ShieldCheck className="h-[16px] w-[16px]" />
              Tài khoản theo vai trò
            </h2>
            {byRole.map((r) => (
              <div key={r.role} className="flex flex-col gap-[5px]">
                <div className="flex justify-between text-[13px]">
                  <span className="text-[var(--text-secondary)]">{ROLE_LABELS[r.role]}</span>
                  <b className="font-semibold text-[var(--text-primary)] tabular-nums">{r.count}</b>
                </div>
                <span className="h-[8px] overflow-hidden rounded-full bg-[var(--primary-tint)]">
                  <span
                    className="block h-full rounded-full bg-[var(--chart-primary)] transition-[width] duration-200"
                    style={{ width: `${(r.count / maxRoleCount) * 100}%` }}
                  />
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-[10px] border-t border-[var(--line-divider)] pt-[18px]">
            <h2 className="m-0 text-[15px] font-semibold text-[var(--text-secondary-strong)]">
              Tình hình chung · chỉ xem
            </h2>
            <div className="flex items-center gap-[12px] rounded-[16px] bg-[var(--bg-surface-subtle)] px-[14px] py-[12px]">
              <span className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--primary-tint)] text-[var(--primary-text)]">
                <House className="h-[17px] w-[17px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="text-[12px] text-[var(--text-secondary)]">Hộ đang ở</span>
                <b className="text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">
                  {householdCount ?? '—'}
                </b>
              </span>
            </div>
            <div className="flex items-center gap-[12px] rounded-[16px] bg-[var(--bg-surface-subtle)] px-[14px] py-[12px]">
              <span className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[12px] bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]">
                <Percent className="h-[17px] w-[17px]" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="text-[12px] text-[var(--text-secondary)]">
                  Tỷ lệ thu kỳ {liveMode ? period.label : '11/2026'}
                </span>
                <b className="text-[15px] font-semibold text-[var(--text-primary)] tabular-nums">{collectionText}</b>
                {due !== null && collected !== null && due > 0 && (
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    {formatShortTrieu(collected)} / {formatShortTrieu(due)}
                  </span>
                )}
                {stats.error && <span className="text-[12px] text-[var(--danger-text)]">{stats.error}</span>}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
