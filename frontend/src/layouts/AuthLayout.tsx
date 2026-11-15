import React from 'react'
import { Outlet, Navigate } from 'react-router-dom'
import { useAuth } from '../features/auth/AuthContext'
import { Building2, ShieldCheck } from 'lucide-react'

const CURRENT_YEAR = new Date().getFullYear()

export const AuthLayout: React.FC = () => {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return null
  }

  // Nếu đã đăng nhập thì tự động vào Dashboard
  if (user && !user.mustChangePassword) {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-950 py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-13 w-13 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
            <Building2 className="h-7 w-7" />
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-white">
            Chung Cư BlueMoon
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Hệ thống Quản lý Thu phí &amp; Cư dân
          </p>
        </div>
      </div>

      {/* Auth Card Container */}
      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 shadow-xl sm:p-8">
          <Outlet />
        </div>

        {/* Footer info */}
        <div className="mt-8 text-center text-xs text-slate-400">
          <div className="flex items-center justify-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>Phân quyền 4 cấp: Admin • Kế toán • Cán bộ cư dân • Trưởng BQT</span>
          </div>
          <p className="mt-2 text-slate-400">
            © {CURRENT_YEAR} Ban Quản Trị BlueMoon.
          </p>
        </div>
      </div>
    </div>
  )
}
