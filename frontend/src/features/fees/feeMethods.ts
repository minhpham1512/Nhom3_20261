import type { CalculationMethod } from '@shared'

export const METHOD_LABEL: Record<CalculationMethod, string> = {
  THEO_DIEN_TICH: 'Theo diện tích (đ/m²)',
  THEO_SO_XE: 'Theo số xe (đ/xe)',
  NHAP_TAY: 'Nhập tay từng hộ (điện, nước, internet)',
}

/** Đơn vị của đơn giá; khoản nhập tay không có đơn giá. */
export const UNIT_LABEL: Record<CalculationMethod, string> = {
  THEO_DIEN_TICH: 'đ/m²',
  THEO_SO_XE: 'đ/xe',
  NHAP_TAY: '',
}
