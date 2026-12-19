import type { ComponentType } from 'react'
import { Calendar, CircleCheck, Filter, LayoutGrid, Lock, SquarePen, Users } from 'lucide-react'

/** Nội dung minh hoạ của trang giới thiệu (số liệu mẫu, không lấy từ API). */

type Icon = ComponentType<{ className?: string }>

export type PayTag = 'paid' | 'part' | 'due'

export const PAY_TAG: Record<PayTag, { label: string; className: string }> = {
  paid: { label: 'Đã nộp', className: 'bg-[#E8F5E9] text-[#2E7D31]' },
  part: { label: 'Một phần', className: 'bg-[#FFF8E1] text-[#B26A00]' },
  due: { label: 'Chưa nộp', className: 'bg-[#FDECEA] text-[#C62828]' },
}

export const LEDGER_PREVIEW: { apt: string; head: string; amount: string; tag: PayTag }[] = [
  { apt: 'A-1204', head: 'Nguyễn Văn Hùng', amount: '1.860.000 ₫', tag: 'paid' },
  { apt: 'A-0908', head: 'Trần Thị Mai', amount: '1.420.000 ₫', tag: 'part' },
  { apt: 'B-1502', head: 'Lê Quốc Bảo', amount: '2.105.000 ₫', tag: 'due' },
  { apt: 'B-0311', head: 'Phạm Thu Hà', amount: '1.240.000 ₫', tag: 'paid' },
  { apt: 'C-0716', head: 'Đỗ Minh Khoa', amount: '1.675.000 ₫', tag: 'paid' },
]

export const DEBT_BY_TOWER = [
  { tower: 'Tòa A', households: 18, amount: '52,1 tr ₫', pct: 32 },
  { tower: 'Tòa B', households: 41, amount: '98,4 tr ₫', pct: 61 },
  { tower: 'Tòa C', households: 30, amount: '10,0 tr ₫', pct: 6 },
]

export const REPORT_LINES = [
  { label: 'Phí quản lý', amount: '286,4 tr ₫' },
  { label: 'Phí dịch vụ', amount: '98,7 tr ₫' },
  { label: 'Gửi xe', amount: '27,5 tr ₫' },
]

export const TICKER = [
  { apt: 'A-1204', what: 'nộp tiền mặt', amount: '1.860.000 ₫' },
  { apt: 'B-0311', what: 'chuyển khoản', amount: '1.240.000 ₫' },
  { apt: 'C-0716', what: 'chuyển khoản', amount: '1.675.000 ₫' },
  { apt: 'A-0908', what: 'nộp một phần', amount: '780.000 ₫' },
  { apt: 'B-1108', what: 'nộp tiền mặt', amount: '1.530.000 ₫' },
  { apt: 'C-0302', what: 'chuyển khoản', amount: '1.390.000 ₫' },
]

export const ROLES: { icon: Icon; blob: string; title: string; body: string }[] = [
  {
    icon: SquarePen,
    blob: 'bg-[#FFF1DA]',
    title: 'Kế toán',
    body: 'Lập và huỷ phiếu thu, tra cứu sổ thu theo căn, theo dõi công nợ và nhắc nộp.',
  },
  {
    icon: Users,
    blob: 'bg-[#E8F5E9]',
    title: 'Tổ trưởng / Quản lý',
    body: 'Mở kỳ thu, cấu hình khoản thu, quản lý hộ và cư dân, xem báo cáo tổng hợp.',
  },
  {
    icon: Lock,
    blob: 'bg-[#DBEDFF]',
    title: 'Quản trị viên',
    body: 'Tạo tài khoản, cấp mật khẩu tạm, phân vai trò và khoá hoặc mở lại tài khoản.',
  },
]

export const RECEIPT_LINES = [
  { label: 'Căn hộ', value: 'A-1204 · Nguyễn Văn Hùng' },
  { label: 'Phí quản lý (86 m²)', value: '1.204.000 ₫' },
  { label: 'Phí dịch vụ', value: '456.000 ₫' },
  { label: 'Gửi xe máy (2)', value: '200.000 ₫' },
]

export const PERIOD_STATS: { icon: Icon; value: string; label: string }[] = [
  { icon: Users, value: '320', label: 'Hộ dân' },
  { icon: LayoutGrid, value: '412,6 tr ₫', label: 'Đã thu' },
  { icon: SquarePen, value: '1.240', label: 'Phiếu thu' },
  { icon: CircleCheck, value: '231', label: 'Hộ nộp đủ' },
]

export const DEBT_PREVIEW = [
  { apt: 'B-1502', note: 'Nợ 2 kỳ · từ 10/2026', pct: 90, color: '#E53835', amount: '4.210.000 ₫' },
  { apt: 'A-0908', note: 'Nộp một phần kỳ 11', pct: 45, color: '#FBC02D', amount: '640.000 ₫' },
  { apt: 'C-0302', note: 'Đã nộp đủ', pct: 100, color: '#4CAF4F', amount: '0 ₫' },
]

export const STEPS: { icon: Icon; n: string; title: string; body: string }[] = [
  {
    icon: Calendar,
    n: 'Bước 01',
    title: 'Mở kỳ thu',
    body: 'Chọn tháng, khoản thu áp dụng và hạn nộp. Sổ thu được lập cho toàn bộ hộ.',
  },
  {
    icon: SquarePen,
    n: 'Bước 02',
    title: 'Ghi nhận thanh toán',
    body: 'Kế toán lập phiếu khi cư dân nộp; số còn nợ cập nhật ngay trên sổ.',
  },
  {
    icon: Filter,
    n: 'Bước 03',
    title: 'Đối soát & báo cáo',
    body: 'Cuối kỳ, xem công nợ chuyển kỳ và xuất báo cáo cho ban quản trị.',
  },
]
