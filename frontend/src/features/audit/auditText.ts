import type { AuditAction, AuditLog } from '@shared'
import { formatMoney } from '../bluemoon/format'
import { ROLE_LABELS } from '../bluemoon/seed'
import { METHOD_LABEL } from '../fees/feeMethods'
import { EVENT_TYPE_LABEL, RESIDENCE_TYPE_LABEL } from '../residency/residencyApi'
import { VEHICLE_LABEL } from '../vehicles/vehiclesApi'

/** Nhật ký lưu tên bảng của CSDL; người dùng xem tên nghiệp vụ. */
export const ENTITY_LABEL: Record<string, string> = {
  phieu_thu: 'Phiếu thu, đóng góp',
  phi_phai_nop: 'Khoản phải nộp',
  khoan_thu: 'Khoản thu',
  dot_dong_gop: 'Đợt đóng góp',
  ho_gia_dinh: 'Hộ gia đình',
  nhan_khau: 'Nhân khẩu',
  bien_dong_nhan_khau: 'Biến động nhân khẩu',
  tam_tru_tam_vang: 'Tạm trú, tạm vắng',
  phuong_tien: 'Xe gửi',
  tai_khoan: 'Tài khoản',
}

export const ACTION_LABEL: Record<AuditAction, string> = {
  CREATE: 'Thêm',
  UPDATE: 'Cập nhật',
  DELETE: 'Xóa',
  CANCEL: 'Hủy',
  STATUS_CHANGE: 'Đổi trạng thái',
  RESET_PASSWORD: 'Cấp mật khẩu tạm',
}

/** Các thao tác có cách gọi riêng, rõ hơn "hành động + đối tượng". */
const PHRASE: Record<string, string> = {
  'CREATE:phuong_tien': 'Đăng ký gửi xe',
  'CANCEL:phuong_tien': 'Hủy gửi xe',
  'DELETE:ho_gia_dinh': 'Ngừng quản lý hộ',
  'RESET_PASSWORD:tai_khoan': 'Cấp mật khẩu tạm cho tài khoản',
}

/** Các trường so sánh trước/sau; trường không có ở đây thì không hiện. */
const FIELD_LABEL: Record<string, string> = {
  name: 'tên',
  unitPrice: 'đơn giá',
  effectiveFrom: 'áp dụng từ',
  calculationMethod: 'cách tính',
  vehicleType: 'loại xe',
  status: 'trạng thái',
  role: 'vai trò',
  fullName: 'họ tên',
  phone: 'số điện thoại',
  email: 'email',
  areaM2: 'diện tích',
  moveInDate: 'ngày chuyển đến',
  dateOfBirth: 'ngày sinh',
  gender: 'giới tính',
  identityNumber: 'số CCCD',
  relationshipToHead: 'quan hệ với chủ hộ',
}

const VALUE_LABEL: Record<string, string> = {
  ...ROLE_LABELS,
  ...METHOD_LABEL,
  ...VEHICLE_LABEL,
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Đã khóa',
  HOAT_DONG: 'Đang áp dụng',
  NGUNG_AP_DUNG: 'Ngừng áp dụng',
}

type Values = Record<string, unknown>

const formatDate = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/')
const formatMonth = (month: unknown) => (typeof month === 'string' ? `${month.slice(5)}/${month.slice(0, 4)}` : '')

function formatValue(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return 'trống'
  if (field === 'unitPrice') return formatMoney(Number(value))
  if (field === 'areaM2') return `${Number(value).toLocaleString('vi-VN')} m²`
  const text = String(value)
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return formatDate(text)
  return VALUE_LABEL[text] ?? text
}

/** "đơn giá 100.000 đ → 120.000 đ" cho từng trường thay đổi. */
function changesOf(before: Values, after: Values): string[] {
  return Object.keys(FIELD_LABEL)
    .filter((k) => k in before && k in after && before[k] !== after[k])
    .map((k) => `${FIELD_LABEL[k]} ${formatValue(k, before[k])} → ${formatValue(k, after[k])}`)
}

/** Nhật ký lập danh sách, nhập tiền và đổi hạn nộp: một dòng cho nhiều khoản phải nộp. */
function describeDues(l: AuditLog, v: Values): string {
  const month = `kỳ ${formatMonth(v.month)}`
  if (!Array.isArray(v.items)) {
    const due = typeof v.dueDate === 'string' ? formatDate(v.dueDate) : null
    if (v.createdCount !== undefined) {
      return `Lập danh sách phải nộp ${month} · ${v.createdCount} khoản${due ? ` · hạn nộp ${due}` : ''}`
    }
    return `Đổi hạn nộp ${l.entityLabel ?? 'điện, nước, internet'} ${month} thành ${due} · ${v.updatedCount} khoản`
  }
  const counts = [
    ['thêm', v.createdCount],
    ['sửa', v.updatedCount],
    ['xóa', v.deletedCount],
  ]
    .filter(([, n]) => Number(n) > 0)
    .map(([verb, n]) => `${verb} ${n} hộ`)
  return [`Nhập ${l.entityLabel?.toLowerCase() ?? 'tiền thu hộ'} ${month}`, counts.join(', ')].filter(Boolean).join(' · ')
}

/** Một câu tiếng Việt mô tả thao tác: ai cũng đọc được, không cần biết tên bảng hay id. */
export function describeAuditLog(l: AuditLog): string {
  const before: Values = l.oldValue ?? {}
  const after: Values = l.newValue ?? {}
  if (l.entityType === 'phi_phai_nop') return describeDues(l, after)

  const name = l.entityLabel ?? (l.entityId ? `#${l.entityId}` : '')
  const details: string[] = []
  let phrase =
    PHRASE[`${l.action}:${l.entityType}`] ??
    `${ACTION_LABEL[l.action] ?? l.action} ${(ENTITY_LABEL[l.entityType] ?? l.entityType).toLowerCase()}`

  if (l.entityType === 'phieu_thu') {
    const kind = after.kind === 'CONTRIBUTION' ? 'phiếu đóng góp' : 'phiếu thu'
    phrase = l.action === 'CANCEL' ? `Hủy ${kind}` : `Lập ${kind}`
    const amount = after.totalAmount ?? after.amount
    if (typeof amount === 'number') details.push(formatMoney(amount))
    if (typeof after.reason === 'string') details.push(`lý do: ${after.reason}`)
  } else if (l.entityType === 'bien_dong_nhan_khau') {
    const type = EVENT_TYPE_LABEL[after.eventType as keyof typeof EVENT_TYPE_LABEL]
    phrase = type ? `Ghi nhận ${type.toLowerCase()}:` : 'Ghi nhận biến động:'
    if (typeof after.eventDate === 'string') details.push(`ngày ${formatDate(after.eventDate)}`)
  } else if (l.entityType === 'tam_tru_tam_vang') {
    const type = RESIDENCE_TYPE_LABEL[after.type as keyof typeof RESIDENCE_TYPE_LABEL]
    phrase = `Khai báo ${(type ?? 'tạm trú, tạm vắng').toLowerCase()}:`
    if (typeof after.startDate === 'string' && typeof after.endDate === 'string') {
      details.push(`${formatDate(after.startDate)} đến ${formatDate(after.endDate)}`)
    }
  } else if (l.entityType === 'tai_khoan' && l.action === 'STATUS_CHANGE') {
    phrase = after.status === 'INACTIVE' ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
  } else if (l.entityType === 'khoan_thu' && l.action === 'STATUS_CHANGE') {
    phrase = after.status === 'HOAT_DONG' ? 'Áp dụng lại khoản thu' : 'Ngừng áp dụng khoản thu'
  } else if (l.action === 'UPDATE') {
    details.push(...changesOf(before, after))
  } else if (l.action === 'CREATE' && l.entityType === 'khoan_thu' && Number(after.unitPrice) > 0) {
    details.push(`đơn giá ${formatValue('unitPrice', after.unitPrice)}`)
  } else if (l.action === 'CREATE' && l.entityType === 'tai_khoan') {
    details.push(formatValue('role', after.role))
  }

  return [`${phrase} ${name}`.trim(), ...details].join(' · ')
}
