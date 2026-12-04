import React from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { UserRole } from '@shared'
import { useAuth } from './useAuth'
import { ROLE_LABELS } from '../bluemoon/seed'

interface ProtectedRouteProps {
  allowedRoles?: UserRole[]
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles }) => {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-[var(--bg-page)]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-[3px] border-[var(--primary)] border-t-transparent" />
          <p className="text-[13px] font-medium text-[var(--text-secondary)]">
            Đang kiểm tra phiên làm việc...
          </p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  if (user.mustChangePassword && location.pathname !== '/force-change-password') {
    return <Navigate to="/force-change-password" replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="rounded-[10px] bg-[var(--bg-surface)] p-8 text-center">
        <h2 className="text-[20px] font-bold text-[var(--danger-text)]">
          403 · Không có quyền truy cập
        </h2>
        <p className="mt-2 text-[14px] text-[var(--text-secondary)]">
          Vai trò {ROLE_LABELS[user.role]} không được phân quyền vào trang này.
        </p>
      </div>
    )
  }

  return <Outlet />
}
