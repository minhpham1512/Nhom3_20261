import React from 'react'
import { useAuth } from '../auth/useAuth'
import { AccountantDashboard } from './AccountantDashboard'
import { AdminDashboard } from './AdminDashboard'
import { BoardDashboard } from './BoardDashboard'
import { ResidentHomePage } from '../resident/ResidentHomePage'
import { ResidentOfficerDashboard } from './ResidentOfficerDashboard'

/**
 * Trang Tổng quan: mỗi vai trò có một màn hình riêng, chỉ chứa số liệu
 * và thao tác mà vai trò đó được phép (khớp requireRoles ở backend).
 */
export const DashboardPage: React.FC = () => {
  const { user } = useAuth()

  switch (user?.role) {
    case 'ADMIN':
      return <AdminDashboard />
    case 'CAN_BO_CU_DAN':
      return <ResidentOfficerDashboard />
    case 'TRUONG_BQT':
      return <BoardDashboard />
    case 'CU_DAN':
      return <ResidentHomePage />
    case 'KE_TOAN':
    default:
      return <AccountantDashboard />
  }
}
