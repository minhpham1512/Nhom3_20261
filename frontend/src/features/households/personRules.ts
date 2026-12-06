import { todayIso } from '../bluemoon/liveData'
import { ageOn } from './householdsApi'

// CCCD 12 số hoặc CMND cũ 9 số (giống households.schema.ts ở backend)
const ID_RE = /^(\d{9}|\d{12})$/

/** Lỗi của phần thông tin người (chủ hộ, nhân khẩu, người tạm trú), null nếu hợp lệ. */
export function personProblem(p: { fullName: string; dateOfBirth: string; identityNumber: string }): string | null {
  if (!p.fullName.trim()) return 'Nhập họ tên.'
  if (!p.dateOfBirth) return 'Chọn ngày sinh.'
  if (p.dateOfBirth > todayIso()) return 'Ngày sinh không được ở tương lai.'
  const id = p.identityNumber.trim()
  if (id && !ID_RE.test(id)) return 'Số CCCD/CMND gồm 9 hoặc 12 chữ số.'
  if (!id && ageOn(p.dateOfBirth) >= 14) return 'Từ 14 tuổi trở lên phải có số CCCD.'
  return null
}
