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
import { lazyPage } from './lazyPage'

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
    element: lazyPage(() => import('../features/dashboard/DashboardPage'), 'DashboardPage'),
  },
  {
    path: '/ledger',
    title: 'Sổ thu',
    icon: BookOpen,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/ledger/LedgerPage'), 'LedgerPage'),
  },
  {
    path: '/receipts',
    title: 'Phiếu thu',
    icon: Receipt,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/receipts/ReceiptsPage'), 'ReceiptsPage'),
  },
  {
    path: '/debts',
    title: 'Công nợ',
    icon: Wallet,
    category: 'THU PHÍ & TÀI CHÍNH',
    badgeTone: 'warn',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/debts/DebtsPage'), 'DebtsPage'),
  },
  {
    path: '/fees',
    title: 'Khoản thu',
    icon: ListChecks,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/fees/FeesPage'), 'FeesPage'),
  },
  {
    path: '/campaigns',
    title: 'Đợt đóng góp',
    icon: HeartHandshake,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/campaigns/CampaignsPage'), 'CampaignsPage'),
  },
  {
    path: '/households',
    title: 'Hộ & cư dân',
    icon: Users,
    category: 'VẬN HÀNH & DỮ LIỆU',
    roles: ['ADMIN', 'KE_TOAN', 'CAN_BO_CU_DAN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/households/HouseholdsPage'), 'HouseholdsPage'),
  },
  {
    path: '/reports',
    title: 'Báo cáo',
    icon: ChartColumn,
    category: 'VẬN HÀNH & DỮ LIỆU',
    element: lazyPage(() => import('../features/reports/ReportsPage'), 'ReportsPage'),
  },
  {
    path: '/users',
    title: 'Tài khoản',
    icon: ShieldCheck,
    category: 'QUẢN TRỊ',
    roles: ['ADMIN', 'TRUONG_BQT'],
    element: lazyPage(() => import('../features/users/UsersPage'), 'UsersPage'),
  },
]

export const canAccess = (route: AppRoute, role: UserRole | undefined): boolean =>
  !route.roles || (Boolean(role) && route.roles.includes(role!))
