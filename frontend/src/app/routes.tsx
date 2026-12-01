import type { ComponentType, ReactNode } from 'react'
import {
  BookOpen,
  ChartColumn,
  HeartHandshake,
  LayoutDashboard,
  ListChecks,
  Receipt,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react'
import type { UserRole } from '@shared'
import { DashboardPage } from '../features/dashboard/DashboardPage'
import { LedgerPage } from '../features/ledger/LedgerPage'
import { ReceiptsPage } from '../features/receipts/ReceiptsPage'
import { DebtsPage } from '../features/debts/DebtsPage'
import { FeesPage } from '../features/fees/FeesPage'
import { CampaignsPage } from '../features/campaigns/CampaignsPage'
import { HouseholdsPage } from '../features/households/HouseholdsPage'
import { ReportsPage } from '../features/reports/ReportsPage'
import { UsersPage } from '../features/users/UsersPage'

export type NavGroupHeader = 'THU PHÍ & TÀI CHÍNH' | 'VẬN HÀNH & DỮ LIỆU' | 'QUẢN TRỊ'

export interface AppRoute {
  path: string
  title: string
  icon: ComponentType<{ className?: string }>
  category?: NavGroupHeader
  badgeTone?: 'normal' | 'warn'
  roles?: UserRole[]
  element: ReactNode
}

export const appRoutes: AppRoute[] = [
  {
    path: '/dashboard',
    title: 'Tổng quan',
    icon: LayoutDashboard,
    element: <DashboardPage />,
  },
  {
    path: '/ledger',
    title: 'Sổ thu',
    icon: BookOpen,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: <LedgerPage />,
  },
  {
    path: '/receipts',
    title: 'Phiếu thu',
    icon: Receipt,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: <ReceiptsPage />,
  },
  {
    path: '/debts',
    title: 'Công nợ',
    icon: Wallet,
    category: 'THU PHÍ & TÀI CHÍNH',
    badgeTone: 'warn',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: <DebtsPage />,
  },
  {
    path: '/fees',
    title: 'Khoản thu',
    icon: ListChecks,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: <FeesPage />,
  },
  {
    path: '/campaigns',
    title: 'Đợt đóng góp',
    icon: HeartHandshake,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: <CampaignsPage />,
  },
  {
    path: '/households',
    title: 'Hộ & cư dân',
    icon: Users,
    category: 'VẬN HÀNH & DỮ LIỆU',
    roles: ['ADMIN', 'KE_TOAN', 'CAN_BO_CU_DAN', 'TRUONG_BQT'],
    element: <HouseholdsPage />,
  },
  {
    path: '/reports',
    title: 'Báo cáo',
    icon: ChartColumn,
    category: 'VẬN HÀNH & DỮ LIỆU',
    element: <ReportsPage />,
  },
  {
    path: '/users',
    title: 'Tài khoản',
    icon: ShieldCheck,
    category: 'QUẢN TRỊ',
    roles: ['ADMIN', 'TRUONG_BQT'],
    element: <UsersPage />,
  },
]

export const canAccess = (route: AppRoute, role: UserRole | undefined): boolean =>
  !route.roles || (Boolean(role) && route.roles.includes(role!))
