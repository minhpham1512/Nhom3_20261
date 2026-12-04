import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Eye, EyeOff, Lock, LockKeyhole } from 'lucide-react'
import type { ChangePasswordRequest } from '@shared'
import { api } from '../../lib/client'
import { getApiErrorBody, hasFieldErrors } from '../../lib/errors'
import { useAuth } from './useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { cn } from '../../lib/cn'

export const ForceChangePasswordPage: React.FC = () => {
  const { user, isDemoSession, refreshUser, logout, completeDemoPasswordChange } = useAuth()
  const { flash } = useBlueMoon()
  const navigate = useNavigate()

  const [currentPassword, setCurrentPassword] = useState('')
  const [pw1, setPw1] = useState('')
  const [pw2, setPw2] = useState('')
  const [showPw1, setShowPw1] = useState(false)
  const [showPw2, setShowPw2] = useState(false)
  const [pwErr, setPwErr] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const hasMinLen = pw1.length >= 8
  const hasLetterAndDigit = /\p{L}/u.test(pw1) && /\d/.test(pw1)
  const pwMatch = Boolean(pw2) && pw1 === pw2

  const handleBack = async () => {
    if (user && !user.mustChangePassword) {
      navigate('/dashboard')
      return
    }
    await logout()
    navigate('/login', { replace: true })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPwErr(null)

    if (!hasMinLen || !hasLetterAndDigit) {
      setPwErr('Mật khẩu chưa đạt yêu cầu.')
      return
    }
    if (pw1 !== pw2) {
      setPwErr('Hai mật khẩu chưa khớp.')
      return
    }

    if (isDemoSession) {
      completeDemoPasswordChange()
      flash('Đã đổi mật khẩu')
      navigate('/dashboard', { replace: true })
      return
    }

    setIsSubmitting(true)
    try {
      const payload: ChangePasswordRequest = {
        currentPassword,
        newPassword: pw1,
        confirmNewPassword: pw2,
      }
      await api.put('/me/password', payload)
      await refreshUser()
      flash('Đã đổi mật khẩu')
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const body = getApiErrorBody(err)
      if (hasFieldErrors(body) && body.fields.length > 0) {
        setPwErr(body.fields.map((f) => f.message).join(' '))
      } else if (body?.code === 'INVALID_CURRENT_PASSWORD') {
        setPwErr('Mật khẩu hiện tại không chính xác.')
      } else {
        setPwErr(body?.message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const rules = [
    { ok: hasMinLen, label: 'Ít nhất 8 ký tự' },
    { ok: hasLetterAndDigit, label: 'Có cả chữ và số' },
  ]

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-[28px]">
      <div className="flex flex-col gap-[12px]">
        <h1 className="m-0 text-[clamp(30px,3.2vw,40px)] leading-[1.2] font-light tracking-[-0.02em] text-[var(--login-heading)]">
          Đặt mật khẩu mới
        </h1>
        <p className="m-0 text-[15px] leading-[23px] text-[var(--login-sub)]">
          Bạn đang dùng mật khẩu tạm do quản trị viên cấp. Đặt mật khẩu riêng để tiếp tục.
        </p>
      </div>

      <div className="flex flex-col overflow-hidden rounded-[10px] bg-[var(--bg-surface)] shadow-[var(--shadow-login-card)]">
        {!isDemoSession && (
          <>
            <label className="flex min-h-[64px] cursor-text items-center gap-[14px] bg-[var(--bg-login-field-1)] px-[18px] py-[10px]">
              <Lock className="h-[20px] w-[20px] shrink-0 text-[var(--login-muted)]" />
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <span className="text-[12px] text-[var(--login-muted)]">Mật khẩu hiện tại</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value)
                    setPwErr(null)
                  }}
                  placeholder="••••••••"
                  className="w-full border-0 bg-transparent p-0 text-[15px] text-[var(--login-heading)] outline-none"
                />
              </span>
            </label>
            <span className="h-[1px] bg-[var(--login-divider)]" />
          </>
        )}

        <label className="flex min-h-[64px] cursor-text items-center gap-[14px] bg-[var(--bg-login-field-1)] px-[18px] py-[10px]">
          <Lock className="h-[20px] w-[20px] shrink-0 text-[var(--login-muted)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="text-[12px] text-[var(--login-muted)]">Mật khẩu mới</span>
            <input
              type={showPw1 ? 'text' : 'password'}
              autoComplete="new-password"
              value={pw1}
              onChange={(e) => {
                setPw1(e.target.value)
                setPwErr(null)
              }}
              className="w-full border-0 bg-transparent p-0 text-[15px] text-[var(--login-heading)] outline-none"
            />
          </span>
          <button
            type="button"
            onClick={() => setShowPw1((prev) => !prev)}
            aria-label={showPw1 ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
            className="flex h-7 w-7 items-center justify-center rounded-md border-0 bg-transparent text-[var(--login-muted)] hover:text-[var(--login-heading)]"
            tabIndex={-1}
          >
            {showPw1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </label>

        <span className="h-[1px] bg-[var(--login-divider)]" />

        <label className="flex min-h-[64px] cursor-text items-center gap-[14px] bg-[var(--bg-login-field-2)] px-[18px] py-[10px]">
          <LockKeyhole className="h-[20px] w-[20px] shrink-0 text-[var(--login-muted)]" />
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="text-[12px] text-[var(--login-muted)]">Nhập lại mật khẩu mới</span>
            <input
              type={showPw2 ? 'text' : 'password'}
              autoComplete="new-password"
              value={pw2}
              onChange={(e) => {
                setPw2(e.target.value)
                setPwErr(null)
              }}
              className="w-full border-0 bg-transparent p-0 text-[15px] text-[var(--login-heading)] outline-none"
            />
          </span>
          {pwMatch && (
            <span className="flex h-[20px] w-[20px] shrink-0 items-center justify-center rounded-full bg-[#3CC48F]">
              <Check className="h-[12px] w-[12px] stroke-[2.8] text-white" />
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowPw2((prev) => !prev)}
            aria-label={showPw2 ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
            className="flex h-7 w-7 items-center justify-center rounded-md border-0 bg-transparent text-[var(--login-muted)] hover:text-[var(--login-heading)]"
            tabIndex={-1}
          >
            {showPw2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </label>
      </div>

      <div className="-mt-2 flex flex-col gap-[6px]">
        {rules.map((r) => (
          <span
            key={r.label}
            className={cn(
              'flex items-center gap-[8px] text-[13px]',
              r.ok ? 'text-[#15803D] dark:text-[#71DDB1]' : 'text-[var(--login-sub)]',
            )}
            style={r.ok ? { color: 'var(--success-text)' } : undefined}
          >
            <span
              className={cn(
                'flex h-[16px] w-[16px] items-center justify-center rounded-full text-[10px] font-bold text-white',
                r.ok ? 'bg-[#3CC48F]' : 'bg-[#CBD5E1]',
              )}
            >
              {r.ok ? '✓' : ''}
            </span>
            {r.label}
          </span>
        ))}
      </div>

      {pwErr && (
        <p role="alert" className="-mt-3 m-0 text-[13px] font-medium text-[var(--danger-text)]">
          {pwErr}
        </p>
      )}

      <div className="flex gap-[14px]">
        <button
          type="submit"
          disabled={isSubmitting}
          className="h-[46px] rounded-[10px] border-0 bg-[#1A4EBA] px-[26px] text-[14px] font-semibold text-white shadow-[var(--shadow-login-primary)] transition-[background-color,transform] duration-150 hover:bg-[#0E45B7] active:scale-[0.97] disabled:opacity-60"
        >
          {isSubmitting ? 'Đang lưu…' : 'Lưu và tiếp tục'}
        </button>

        <button
          type="button"
          onClick={handleBack}
          className="h-[46px] rounded-[10px] border-0 bg-[var(--bg-surface)] px-[26px] text-[14px] font-semibold text-[var(--login-heading)] shadow-[var(--shadow-login-secondary)] transition-[background-color,transform] duration-150 hover:bg-[var(--bg-page)]"
        >
          Quay lại
        </button>
      </div>
    </form>
  )
}
