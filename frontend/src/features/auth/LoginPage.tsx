import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isAxiosError } from 'axios'
import { Check, Eye, EyeOff, Lock, User } from 'lucide-react'
import { useAuth } from './useAuth'
import { DEMO_AUTH_ENABLED } from './demoMode'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { getApiErrorBody, getDetailString } from '../../lib/errors'
import { cn } from '../../lib/cn'

const REMEMBER_USER_KEY = 'bluemoon-remember-username'

function formatVietnamTime(iso: string): string | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('hour')}:${get('minute')} ngày ${get('day')}/${get('month')}/${get('year')}`
}

export const LoginPage: React.FC = () => {
  const { login } = useAuth()
  const { isAccountEnabled } = useBlueMoon()
  const navigate = useNavigate()

  const [username, setUsername] = useState<string>(() => {
    try {
      return window.localStorage.getItem(REMEMBER_USER_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [authNote, setAuthNote] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const userOk = username.trim().length >= 3

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setAuthNote(null)

    const cleanUser = username.trim()
    if (!cleanUser || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.')
      return
    }

    // Danh sách tài khoản mẫu chỉ có nghĩa ở chế độ demo; tài khoản thật do backend kiểm tra.
    if (DEMO_AUTH_ENABLED && !isAccountEnabled(cleanUser)) {
      setErrorMsg('Tài khoản đã bị vô hiệu hóa.')
      return
    }

    setIsSubmitting(true)
    try {
      const loggedUser = await login({ username: cleanUser, password }, remember)
      try {
        if (remember) {
          window.localStorage.setItem(REMEMBER_USER_KEY, cleanUser)
        } else {
          window.localStorage.removeItem(REMEMBER_USER_KEY)
        }
      } catch {
        // ignore storage errors
      }
      if (loggedUser.mustChangePassword) {
        navigate('/force-change-password', { replace: true })
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      const demoErr = err as Error & { demoCode?: string; lockedUntil?: string }
      if (demoErr.demoCode === 'ACCOUNT_LOCKED') {
        const until = demoErr.lockedUntil ? formatVietnamTime(demoErr.lockedUntil) : null
        setErrorMsg(until ? `Tài khoản đang bị tạm khóa đến ${until}.` : demoErr.message)
        return
      }
      if (demoErr.demoCode === 'INVALID_CREDENTIALS') {
        setErrorMsg(demoErr.message)
        return
      }

      const status = isAxiosError(err) ? err.response?.status : undefined
      const body = getApiErrorBody(err)
      const code = body?.code

      if (status === 423 || code === 'ACCOUNT_LOCKED') {
        const lockedUntil = getDetailString(body, 'lockedUntil')
        const until = lockedUntil ? formatVietnamTime(lockedUntil) : null
        setErrorMsg(
          until
            ? `Tài khoản đang bị tạm khóa đến ${until}.`
            : 'Tài khoản đang bị tạm khóa do nhập sai mật khẩu nhiều lần. Vui lòng thử lại sau.',
        )
      } else if (status === 401 || code === 'INVALID_CREDENTIALS') {
        setErrorMsg('Tên đăng nhập hoặc mật khẩu không đúng, hoặc tài khoản đã bị vô hiệu hóa.')
      } else {
        setErrorMsg(body?.message || 'Không thể đăng nhập. Vui lòng thử lại.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const socialButtons = [
    {
      label: 'Google',
      ariaLabel: 'Đăng nhập bằng Google',
      className: 'bg-white',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.09.73-2.48 1.16-4.22 1.16-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.04 21.15 7.21 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.03 14.02A7.19 7.19 0 0 1 4.65 12c0-.7.13-1.38.38-2.02V6.84H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.16l4-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.85c1.8 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.04 2.85 1.03 6.84l4 3.14C6.01 7.04 8.76 4.85 12 4.85Z"
          />
        </svg>
      ),
    },
    {
      label: 'Facebook',
      ariaLabel: 'Đăng nhập bằng Facebook',
      className: 'bg-[#1877F2]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[20px] w-[20px]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M15.12 5.32H17V2.14A26.11 26.11 0 0 0 14.26 2c-2.72 0-4.58 1.66-4.58 4.7v2.62H6.61v3.56h3.07V22h3.68v-9.12h3.06l.46-3.56h-3.52V7.05c0-1.05.29-1.73 1.76-1.73Z"
          />
        </svg>
      ),
    },
    {
      label: 'X (Twitter)',
      ariaLabel: 'Đăng nhập bằng X (Twitter)',
      className: 'bg-[var(--x-social-bg)]',
      icon: (
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M18.9 2.25h3.3l-7.21 8.24L23.5 21.75h-6.65l-5.21-6.81-5.96 6.81H2.38l7.71-8.82L1.95 2.25h6.82l4.71 6.23 5.42-6.23Zm-1.16 17.52h1.83L7.75 4.13H5.79l11.95 15.64Z"
          />
        </svg>
      ),
    },
  ]

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-[28px]">
      <div className="flex flex-col gap-[12px]">
        <h1 className="m-0 text-[clamp(30px,3.2vw,40px)] leading-[1.2] font-light tracking-[-0.02em] text-[var(--login-heading)]">
          Chào mừng trở <span className="whitespace-nowrap">lại :)</span>
        </h1>
        <p className="m-0 text-[15px] leading-[23px] text-[var(--login-sub)] text-pretty">
          Đăng nhập để quản lý sổ thu, phiếu thu và cư dân chung cư BlueMoon.
        </p>
      </div>

      <div className="flex flex-col overflow-hidden rounded-[10px] bg-[var(--bg-surface)] shadow-[var(--shadow-login-card)]">
        <label className="flex min-h-[64px] cursor-text items-center gap-[14px] bg-[var(--bg-login-field-1)] px-[18px] py-[10px]">
          <User className="h-[20px] w-[20px] shrink-0 text-[var(--login-muted)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="text-[12px] text-[var(--login-muted)]">Tên đăng nhập</span>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value)
                setErrorMsg(null)
              }}
              placeholder="ví dụ: ketoan01"
              className="w-full border-0 bg-transparent p-0 text-[15px] text-[var(--login-heading)] outline-none"
            />
          </span>
          {userOk && (
            <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-[#3CC48F]">
              <Check className="h-[12px] w-[12px] stroke-[2.8] text-white" />
            </span>
          )}
        </label>

        <span className="h-[1px] bg-[var(--login-divider)]" />

        <label className="flex min-h-[64px] cursor-text items-center gap-[14px] bg-[var(--bg-login-field-2)] px-[18px] py-[10px]">
          <Lock className="h-[20px] w-[20px] shrink-0 text-[var(--login-muted)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="text-[12px] text-[var(--login-muted)]">Mật khẩu</span>
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                setErrorMsg(null)
              }}
              placeholder="••••••••"
              className="w-full border-0 bg-transparent p-0 text-[15px] text-[var(--login-heading)] outline-none"
            />
          </span>
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="flex h-7 w-7 items-center justify-center rounded-md border-0 bg-transparent text-[var(--login-muted)] hover:text-[var(--login-heading)]"
            tabIndex={-1}
          >
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </label>
      </div>

      <div className="-mt-2 flex items-center justify-between gap-[12px]">
        <button
          type="button"
          role="switch"
          aria-checked={remember}
          onClick={() => setRemember((prev) => !prev)}
          className="flex items-center gap-[8px] border-0 bg-transparent py-[6px] text-[13px] text-[var(--login-sub)]"
        >
          <span
            className={cn(
              'flex h-[18px] w-[18px] items-center justify-center rounded-full transition-colors',
              remember ? 'bg-[#3CC48F]' : 'border-[1.5px] border-[#CBD5E1] bg-white',
            )}
          >
            {remember && <Check className="h-[11px] w-[11px] stroke-[3] text-white" />}
          </span>
          Ghi nhớ đăng nhập
        </button>

        <button
          type="button"
          onClick={() =>
            setAuthNote(
              'Liên hệ quản trị viên để được cấp mật khẩu tạm. Lần đăng nhập sau bạn sẽ đặt lại mật khẩu riêng.',
            )
          }
          className="border-0 bg-transparent py-[6px] text-[13px] text-[var(--login-sub)] hover:text-[var(--primary-text)]"
        >
          Quên mật khẩu?
        </button>
      </div>

      {errorMsg && (
        <p
          role="alert"
          className="-mt-3 m-0 rounded-[10px] bg-[var(--danger-bg)] px-[14px] py-[10px] text-[13px] font-medium text-[var(--danger-text)]"
        >
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap gap-[14px]">
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-[46px] rounded-[10px] border-0 bg-[#1A4EBA] px-[26px] text-[14px] font-semibold text-white shadow-[var(--shadow-login-primary)] transition-[background-color,transform] duration-150 hover:bg-[#0E45B7] active:scale-[0.97] disabled:opacity-60"
        >
          {isSubmitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
        </button>

        <button
          type="button"
          onClick={() =>
            setAuthNote(
              'Tài khoản do quản trị viên cấp theo vai trò (Kế toán, Cán bộ cư dân, BQT). Gửi yêu cầu tới admin@bluemoon.example.',
            )
          }
          className="h-[46px] rounded-[10px] border-0 bg-[var(--bg-surface)] px-[26px] text-[14px] font-semibold text-[var(--login-heading)] shadow-[var(--shadow-login-secondary)] transition-[background-color,transform] duration-150 hover:bg-[var(--bg-page)] active:scale-[0.97]"
        >
          Tạo tài khoản
        </button>
      </div>

      {authNote && (
        <p
          role="status"
          className="-mt-2 m-0 rounded-[10px] bg-[var(--login-note-bg)] px-[14px] py-[10px] text-[13px] leading-[19px] text-[var(--login-note-text)]"
        >
          {authNote}
        </p>
      )}

      <div className="flex flex-col gap-[14px]">
        <span className="text-[13px] text-[var(--login-muted)]">Hoặc đăng nhập bằng</span>
        <div className="flex gap-[14px]">
          {socialButtons.map((s) => (
            <button
              key={s.label}
              type="button"
              aria-label={s.ariaLabel}
              title={s.ariaLabel}
              onClick={() =>
                setAuthNote(`Đăng nhập bằng ${s.label} cần quản trị viên liên kết tài khoản trước.`)
              }
              className={cn(
                'flex h-[44px] w-[44px] items-center justify-center rounded-[10px] border-0 shadow-[0_1px_2px_rgba(15,23,42,.06),0_6px_16px_rgba(15,23,42,.08)] transition-transform duration-150 hover:-translate-y-[2px]',
                s.className,
              )}
            >
              {s.icon}
            </button>
          ))}
        </div>
      </div>
    </form>
  )
}
