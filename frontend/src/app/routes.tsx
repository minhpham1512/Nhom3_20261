import type { ComponentType, ReactNode } from 'react'
import {
  BookOpen,
  Car,
  ChartColumn,
  HeartHandshake,
  LayoutDashboard,
  ListChecks,
  Receipt,
  ReceiptText,
  ScrollText,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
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
  /** Trang chỉ có ở chế độ demo (chưa nối API): ẩn khỏi menu khi đăng nhập thật. */
  demoOnly?: boolean
  /** Trang chỉ chạy với API: ẩn khỏi menu ở chế độ demo. */
  liveOnly?: boolean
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
    path: '/my-payments',
    title: 'Phí & phiếu thu',
    icon: ReceiptText,
    // Khớp backend: /api/my-household/* chỉ cho CU_DAN
    roles: ['CU_DAN'],
    element: lazyPage(() => import('../features/resident/ResidentPaymentsPage'), 'ResidentPaymentsPage'),
  },
  {
    path: '/ledger',
    title: 'Sổ thu',
    icon: BookOpen,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    // Sổ thu chỉ chạy trên dữ liệu mẫu; khi đăng nhập thật dùng trang Công nợ.
    demoOnly: true,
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
    path: '/utility-charges',
    title: 'Điện, nước, internet',
    icon: Zap,
    category: 'THU PHÍ & TÀI CHÍNH',
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT'],
    liveOnly: true,
    element: lazyPage(() => import('../features/utilities/UtilityChargesPage'), 'UtilityChargesPage'),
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
    path: '/vehicles',
    title: 'Gửi xe',
    icon: Car,
    category: 'VẬN HÀNH & DỮ LIỆU',
    roles: ['ADMIN', 'KE_TOAN', 'CAN_BO_CU_DAN', 'TRUONG_BQT'],
    liveOnly: true,
    element: lazyPage(() => import('../features/vehicles/VehiclesPage'), 'VehiclesPage'),
  },
  {
    path: '/reports',
    title: 'Báo cáo',
    icon: ChartColumn,
    category: 'VẬN HÀNH & DỮ LIỆU',
    // Khớp backend: /api/reports/fees (ADMIN, KE_TOAN, TRUONG_BQT),
    // /api/reports/residents (ADMIN, TRUONG_BQT, CAN_BO_CU_DAN). Cán bộ cư dân chỉ thấy phần báo cáo cư dân.
    roles: ['ADMIN', 'KE_TOAN', 'TRUONG_BQT', 'CAN_BO_CU_DAN'],
    element: lazyPage(() => import('../features/reports/ReportsPage'), 'ReportsPage'),
  },
  {
    path: '/users',
    title: 'Tài khoản',
    icon: ShieldCheck,
    category: 'QUẢN TRỊ',
    // Khớp backend: /api/users chỉ cho ADMIN
    roles: ['ADMIN'],
    element: lazyPage(() => import('../features/users/UsersPage'), 'UsersPage'),
  },
  {
    path: '/audit-logs',
    title: 'Nhật ký',
    icon: ScrollText,
    category: 'QUẢN TRỊ',
    // Khớp backend: /api/audit-logs chỉ cho TRUONG_BQT
    roles: ['TRUONG_BQT'],
    element: lazyPage(() => import('../features/audit/AuditLogsPage'), 'AuditLogsPage'),
  },
]

export const canAccess = (route: AppRoute, role: UserRole | undefined): boolean =>
  !route.roles || (Boolean(role) && route.roles.includes(role!))
