import React, { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { KeyRound, LogOut, Menu, Moon, Sun, X } from 'lucide-react'
import { useAuth } from '../features/auth/useAuth'
import { useTheme } from '../features/theme/useTheme'
import { useBlueMoon } from '../features/bluemoon/useBlueMoon'
import { ROLE_LABELS } from '../features/bluemoon/seed'
import { currentPeriodHeader } from '../features/bluemoon/liveData'
import { appRoutes, canAccess, type NavGroupHeader } from '../app/routes'
import { AppDrawer } from '../components/AppDrawer'
import { ToastNotification } from '../components/BlueMoonUI'
import { GlobalSearchBox } from '../features/search/GlobalSearchBox'
import { cn } from '../lib/cn'
import { useLoadable } from '../features/households/householdsApi'
import { billingApi } from '../features/receipts/receiptsApi'
import type { UserRole } from '@shared'

/** Vai trò được gọi GET /api/debts (khớp backend). */
const DEBT_READERS: UserRole[] = ['ADMIN', 'KE_TOAN', 'TRUONG_BQT']

const GROUP_ORDER: Array<NavGroupHeader | undefined> = [
  undefined,
  'THU PHÍ & TÀI CHÍNH',
  'VẬN HÀNH & DỮ LIỆU',
  'QUẢN TRỊ',
]

export const MainLayout: React.FC = () => {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { countPartial, countUnpaid, overdueHouseholds, toast, closeDrawer, liveMode } = useBlueMoon()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  // Trang /search đã có ô tìm kiếm riêng
  const onSearchPage = pathname === '/search'
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const visibleRoutes = appRoutes.filter((r) => canAccess(r, user?.role) && !(liveMode ? r.demoOnly : r.liveOnly))
  const grouped = GROUP_ORDER.map((header) => ({
    header,
    items: visibleRoutes.filter((r) => r.category === header),
  })).filter((g) => g.items.length > 0)

  // Đăng nhập thật: số hộ còn nợ lấy từ GET /api/debts (chỉ cần tổng, pageSize = 1).
  // Tải lại mỗi khi chuyển trang để con số không cũ sau khi thu tiền.
  const canReadDebts = Boolean(user && DEBT_READERS.includes(user.role))
  const liveDebtCount = useLoadable(liveMode && canReadDebts ? `nav-debts-${pathname}` : null, () =>
    billingApi.listDebts({ page: 1, pageSize: 1 }).then((d) => d.total),
  )

  const getBadgeForPath = (path: string): string | undefined => {
    if (liveMode) {
      if (path === '/debts' && liveDebtCount.data) return String(liveDebtCount.data)
      return undefined
    }
    if (path === '/ledger') return String(countPartial + countUnpaid)
    if (path === '/debts') return String(overdueHouseholds.length)
    return undefined
  }

  const handleLogout = async () => {
    closeDrawer()
    await logout()
    navigate('/login', { replace: true })
  }

  const sidebarContent = (
    <div className="flex h-full flex-col overflow-y-auto px-[18px] pt-[28px] pb-[22px]">
      <div className="mb-[14px] flex h-[44px] items-center justify-between px-[10px]">
        <div className="flex items-center gap-[10px]">
          <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#1A4EBA]">
            <Moon className="h-[18px] w-[18px] text-white" />
          </span>
          <span className="text-[19px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
            BlueMoon
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Đóng menu"
          className="flex h-8 w-8 items-center justify-center rounded-[8px] border-0 bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex flex-col">
        {grouped.map((group) => (
          <div key={group.header ?? 'top'} className="flex flex-col gap-[4px]">
            {group.header && (
              <p className="mx-[14px] mt-[16px] mb-[4px] text-[12px] font-semibold tracking-[0.04em] uppercase text-[var(--text-muted)]">
                {group.header}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              const badge = getBadgeForPath(item.path)
              const isWarn = item.badgeTone === 'warn'
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => {
                    closeDrawer()
                    setMobileMenuOpen(false)
                  }}
                  className={({ isActive }) =>
                    cn(
                      'flex h-[46px] items-center gap-[14px] rounded-[12px] px-[14px] text-[15px] no-underline transition-[background-color] duration-150 hover:no-underline',
                      isActive
                        ? 'bg-[#1A4EBA] font-semibold text-white hover:bg-[#1A4EBA] hover:text-white'
                        : 'bg-transparent font-normal text-[var(--text-nav)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-nav)]',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon className="h-[20px] w-[20px] shrink-0" />
                      <span className="flex-1 whitespace-nowrap">{item.title}</span>
                      {badge && (
                        <span
                          className={cn(
                            'rounded-full px-[8px] py-[2px] text-[12px] font-semibold tabular-nums',
                            isActive
                              ? 'bg-white/20 text-white'
                              : isWarn
                                ? 'bg-[var(--kpi-warning-bg)] text-[var(--kpi-warning-ink)]'
                                : 'bg-[var(--bg-segmented)] text-[var(--text-secondary)]',
                          )}
                        >
                          {badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </div>

      {/* Nhóm tiện ích nằm ngay dưới menu chính (không đẩy xuống đáy, tránh khoảng trống lớn khi ít mục) */}
      <div className="mt-[16px] flex flex-col gap-[2px] border-t border-[var(--line-divider)] pt-[12px]">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-[46px] items-center gap-[14px] rounded-[12px] border-0 bg-transparent px-[14px] text-left text-[15px] font-normal text-[var(--text-nav)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
        >
          {theme === 'dark' ? (
            <Sun className="h-[20px] w-[20px] shrink-0" />
          ) : (
            <Moon className="h-[20px] w-[20px] shrink-0" />
          )}
          <span className="whitespace-nowrap">
            {theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            closeDrawer()
            setMobileMenuOpen(false)
            navigate('/force-change-password')
          }}
          className="flex h-[46px] items-center gap-[14px] rounded-[12px] border-0 bg-transparent px-[14px] text-left text-[15px] font-normal text-[var(--text-nav)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
        >
          <KeyRound className="h-[20px] w-[20px] shrink-0" />
          <span className="whitespace-nowrap">Đổi mật khẩu</span>
        </button>

        <button
          type="button"
          onClick={handleLogout}
          className="flex h-[46px] items-center gap-[14px] rounded-[12px] border-0 bg-transparent px-[14px] text-left text-[15px] font-normal text-[var(--text-nav)] transition-[background-color] duration-150 hover:bg-[var(--logout-hover-bg)] hover:text-[var(--logout-hover-text)]"
        >
          <LogOut className="h-[20px] w-[20px] shrink-0" />
          <span className="whitespace-nowrap">Đăng xuất</span>
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[var(--bg-page)]">
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-[rgba(20,24,31,.28)] lg:hidden"
        />
      )}

      <nav
        aria-label="Điều hướng chính"
        className={cn(
          'fixed inset-y-0 left-0 z-35 h-screen w-[256px] shrink-0 rounded-r-[20px] bg-[var(--bg-surface)] transition-transform duration-200 lg:sticky lg:top-0 lg:translate-x-0',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {sidebarContent}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[56px] shrink-0 items-center justify-between gap-[16px] px-[28px]">
          <div className="flex min-w-0 items-center gap-[12px]">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] text-[var(--text-primary)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <span className="hidden items-center gap-[8px] text-[13px] text-[var(--text-secondary)] md:flex">
              <span className="h-[8px] w-[8px] shrink-0 rounded-full bg-[#1A4EBA]" />
              {/* Cư dân xem hạn nộp riêng của từng khoản, không hiện hạn chung. Dữ liệu thật dùng ngày máy; chế độ demo giữ ngày giả của dữ liệu mẫu. */}
              <span>{liveMode ? currentPeriodHeader(user?.role !== 'CU_DAN') : 'Kỳ 11/2026 · hạn nộp 15/11 · hôm nay 16/11'}</span>
            </span>
          </div>

          {/* Cư dân không được tra cứu hộ khác */}
          {!onSearchPage && user?.role !== 'CU_DAN' && <GlobalSearchBox />}

          {user && (
            <span className="hidden text-[12px] text-[var(--text-muted)] sm:inline">
              {user.fullName} · {ROLE_LABELS[user.role]}
            </span>
          )}
        </header>

        <main className="flex w-full max-w-[1360px] flex-1 flex-col gap-[16px] px-[28px] pt-[22px] pb-[48px]">
          <Outlet />
        </main>
      </div>

      <AppDrawer />
      <ToastNotification message={toast} />
    </div>
  )
}
