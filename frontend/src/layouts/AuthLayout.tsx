import React from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import { useAuth } from '../features/auth/useAuth'
import { AuthIllustration } from '../features/auth/AuthIllustrations'
import { useTheme } from '../features/theme/useTheme'
import { useBlueMoon } from '../features/bluemoon/useBlueMoon'
import { ToastNotification } from '../components/BlueMoonUI'

export const AuthLayout: React.FC = () => {
  const { user, isLoading } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { toast } = useBlueMoon()
  const location = useLocation()

  if (isLoading) {
    return null
  }

  // Only redirect away from /login if user is already authenticated and doesn't need password change
  if (location.pathname === '/login' && user && !user.mustChangePassword) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-[var(--bg-page)] lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="relative flex flex-col px-6 pt-7 pb-6 lg:px-10 lg:pb-12">
        <div className="flex items-center justify-between">
          <span className="text-[22px] font-bold tracking-[-0.02em] text-[var(--primary-text)]">
            bluemoon
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)] lg:hidden"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="hidden flex-1 items-center justify-center py-6 lg:flex">
          <div className="aspect-[4/3] w-full max-w-[620px]">
            <AuthIllustration variant="building" />
          </div>
        </div>
      </div>

      <div className="relative flex items-center justify-center px-6 py-8 lg:justify-start lg:py-12 lg:pr-16 lg:pl-6">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
          title={theme === 'dark' ? 'Giao diện sáng' : 'Giao diện tối'}
          className="absolute top-7 right-8 hidden h-9 items-center gap-2 rounded-[10px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)] lg:inline-flex"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>
        </button>

        <div className="flex w-full max-w-[440px] flex-col gap-[28px]">
          <Outlet />
        </div>
      </div>

      <ToastNotification message={toast} />
    </div>
  )
}
