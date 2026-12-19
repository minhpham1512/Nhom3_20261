import { isAxiosError } from 'axios'
import type { StatisticsResponse } from '@shared'
import { api } from '../../lib/client'
import { useLoadable } from '../households/householdsApi'

export type PeriodType = StatisticsResponse['periodType']

export const PERIOD_LABEL: Record<PeriodType, string> = { MONTH: 'Tháng', QUARTER: 'Quý', YEAR: 'Năm' }

/** Khoảng thống kê: cả năm đã chọn (MONTH, QUARTER) hoặc 5 năm tính đến năm đó (YEAR). */
export function statsRange(periodType: PeriodType, year: number) {
  const fromYear = periodType === 'YEAR' ? year - 4 : year
  return { from: `${fromYear}-01-01`, to: `${year}-12-31` }
}

/** Nhãn ngắn cho trục X: 2026-11 → 11/26, 2026-Q4 → Q4/26, 2026 → 2026 */
export function shortPeriodLabel(period: string): string {
  if (/^\d{4}-\d{2}$/.test(period)) return `${period.slice(5)}/${period.slice(2, 4)}`
  const q = period.match(/^(\d{4})-(Q\d)$/)
  return q ? `${q[2]}/${q[1].slice(2)}` : period
}

/* ---------- Gọi API (doc/swagger.yaml, US25) ---------- */

export const reportsApi = {
  getStats: (params: { periodType: PeriodType; from: string; to: string }) =>
    api.get<StatisticsResponse>('/stats', { params }).then((r) => r.data),
}

export function useStats(periodType: PeriodType, year: number) {
  return useLoadable(`${periodType}-${year}`, () =>
    reportsApi.getStats({ periodType, ...statsRange(periodType, year) }),
  )
}

/* ---------- Xuất báo cáo (US26) ---------- */

export type ReportFormat = 'xlsx' | 'pdf'

/** Lưu Blob thành file: tạo link tạm trỏ tới dữ liệu rồi "bấm" vào nó. */
function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

/** Với responseType 'blob', body lỗi cũng là Blob: đọc lại thành JSON để apiErrorMessage dùng được. */
async function unwrapBlobError(err: unknown): Promise<never> {
  if (isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      err.response.data = JSON.parse(await err.response.data.text())
    } catch {
      /* body không phải JSON: giữ nguyên, apiErrorMessage sẽ dùng thông báo mặc định */
    }
  }
  throw err
}

/** Gọi API trả file rồi lưu về máy với tên đã đặt (cùng mẫu tên server dùng). */
async function downloadFile(url: string, params: Record<string, string>, fileName: string) {
  const blob = await api.get<Blob>(url, { params, responseType: 'blob' }).then((r) => r.data, unwrapBlobError)
  saveBlob(blob, fileName)
}

/** Tải báo cáo thu phí cùng khoảng thống kê đang xem trên trang. */
export async function downloadFeeReport(format: ReportFormat, periodType: PeriodType, year: number) {
  const { from, to } = statsRange(periodType, year)
  await downloadFile('/reports/fees', { format, periodType, from, to }, `bao-cao-thu-phi_${from}_${to}.${format}`)
}

/* ---------- Báo cáo hộ và nhân khẩu (US12) ---------- */

export type ResidentReportType = 'HOUSEHOLDS' | 'MEMBERS' | 'RESIDENCE_RECORDS'

export const RESIDENT_REPORT_LABEL: Record<ResidentReportType, string> = {
  HOUSEHOLDS: 'Hộ gia đình',
  MEMBERS: 'Nhân khẩu',
  RESIDENCE_RECORDS: 'Tạm trú, tạm vắng',
}

/** HOUSEHOLDS, MEMBERS: dữ liệu tại ngày chốt asOf; RESIDENCE_RECORDS: bản ghi trong khoảng from–to. */
export async function downloadResidentReport(
  q: { reportType: 'HOUSEHOLDS' | 'MEMBERS'; asOf: string } | { reportType: 'RESIDENCE_RECORDS'; from: string; to: string },
) {
  const fileName =
    q.reportType === 'RESIDENCE_RECORDS'
      ? `bao-cao-tam-tru-tam-vang_${q.from}_${q.to}.xlsx`
      : `bao-cao-${q.reportType === 'HOUSEHOLDS' ? 'ho-gia-dinh' : 'nhan-khau'}_${q.asOf}.xlsx`
  await downloadFile('/reports/residents', q, fileName)
}
