import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Household,
  HouseholdCreateRequest,
  HouseholdDetail,
  HouseholdListResponse,
  HouseholdStatus,
  HouseholdUpdateRequest,
  ImportResult,
  Member,
  MemberCreateRequest,
  MemberStatus,
  MemberUpdateRequest,
} from '@shared'
import { api } from '../../lib/client'
import { apiErrorMessage } from '../../lib/errors'

/* ---------- Nhãn hiển thị ---------- */

export const MEMBER_STATUS_META: Record<MemberStatus, { label: string; tone: 'neutral' | 'info' | 'warning' }> = {
  THUONG_TRU: { label: 'Thường trú', tone: 'neutral' },
  TAM_TRU: { label: 'Tạm trú', tone: 'info' },
  TAM_VANG: { label: 'Tạm vắng', tone: 'warning' },
  DA_CHUYEN_DI: { label: 'Đã chuyển đi', tone: 'neutral' },
  DA_QUA_DOI: { label: 'Đã qua đời', tone: 'neutral' },
}

export const HOUSEHOLD_STATUS_LABEL: Record<HouseholdStatus, string> = {
  DANG_O: 'Đang ở',
  DA_CHUYEN_DI: 'Đã chuyển đi',
}

export const GENDERS = ['Nam', 'Nữ', 'Khác'] as const

/** Tuổi tròn tính đến hôm nay (ngày sinh YYYY-MM-DD). Từ 14 tuổi bắt buộc có CCCD. */
export function ageOn(dateOfBirth: string, today = new Date()): number {
  const [y, m, d] = dateOfBirth.split('-').map(Number)
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age
}

/** Số m² hiển thị kiểu Việt Nam: 72,5 m². */
export function formatArea(areaM2: number): string {
  return `${areaM2.toLocaleString('vi-VN', { maximumFractionDigits: 2 })} m²`
}

/* ---------- Gọi API (xem doc/swagger.yaml, US07–US09) ---------- */

export const householdsApi = {
  list: (params: { page?: number; pageSize?: number; q?: string; status?: HouseholdStatus | 'ALL'; apartmentCode?: string }) =>
    api.get<HouseholdListResponse>('/households', { params }).then((r) => r.data),
  get: (id: number) => api.get<HouseholdDetail>(`/households/${id}`).then((r) => r.data),
  create: (body: HouseholdCreateRequest) => api.post<HouseholdDetail>('/households', body).then((r) => r.data),
  update: (id: number, body: HouseholdUpdateRequest) =>
    api.patch<Household>(`/households/${id}`, body).then((r) => r.data),
  remove: (id: number) => api.delete(`/households/${id}`).then(() => undefined),
  addMember: (householdId: number, body: MemberCreateRequest) =>
    api.post<Member>(`/households/${householdId}/members`, body).then((r) => r.data),
  updateMember: (memberId: number, body: MemberUpdateRequest) =>
    api.patch<Member>(`/members/${memberId}`, body).then((r) => r.data),
  /** US13. Client mặc định gửi JSON, nên phải ghi rõ multipart để axios gửi FormData đúng dạng. */
  importExcel: (file: File, dryRun: boolean) => {
    const form = new FormData()
    form.append('file', file)
    form.append('dryRun', String(dryRun))
    return api
      .post<ImportResult>('/imports/households-members', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      .then((r) => r.data)
  },
}

/** Tổng số hộ đang ở và tổng diện tích (dùng tính "Dự kiến mỗi kỳ" của phí dịch vụ). */
export async function fetchActiveHouseholdTotals(): Promise<{ count: number; areaM2: number }> {
  const pageSize = 100
  let areaM2 = 0
  let count = 0
  for (let page = 1; ; page += 1) {
    const data = await householdsApi.list({ page, pageSize, status: 'DANG_O' })
    for (const h of data.items) areaM2 += h.areaM2
    count = data.total
    if (page * pageSize >= data.total || data.items.length === 0) break
  }
  return { count, areaM2: Math.round(areaM2 * 100) / 100 }
}

/* ---------- Hook ---------- */

interface Loadable<T> {
  data: T | null
  /** Đang tải lần đầu hoặc tải lại (dữ liệu cũ vẫn giữ để bảng không nhấp nháy). */
  loading: boolean
  error: string | null
  reload: () => Promise<void>
}

interface LoadResult<T> {
  key: string
  data: T | null
  error: string | null
}

/**
 * Tải dữ liệu theo `key`: key đổi thì tải lại. key = null thì không tải.
 * Trạng thái "đang tải" suy ra từ việc kết quả hiện có thuộc key cũ, nên effect không phải setState đồng bộ.
 */
export function useLoadable<T>(key: string | null, fetcher: () => Promise<T>): Loadable<T> {
  const [result, setResult] = useState<LoadResult<T> | null>(null)
  const [reloading, setReloading] = useState(false)
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  const fetchFor = useCallback(async (k: string): Promise<LoadResult<T>> => {
    try {
      return { key: k, data: await fetcherRef.current(), error: null }
    } catch (err) {
      return { key: k, data: null, error: apiErrorMessage(err, 'Không tải được dữ liệu.') }
    }
  }, [])

  useEffect(() => {
    if (key === null) return
    let cancelled = false
    void fetchFor(key).then((r) => {
      // Lỗi thì giữ dữ liệu cũ (nếu có) và hiện thông báo.
      if (!cancelled) setResult((prev) => (r.error ? { ...r, data: prev?.data ?? null } : r))
    })
    return () => {
      cancelled = true
    }
  }, [key, fetchFor])

  const reload = useCallback(async () => {
    if (key === null) return
    setReloading(true)
    const r = await fetchFor(key)
    setResult((prev) => (r.error ? { ...r, data: prev?.data ?? null } : r))
    setReloading(false)
  }, [key, fetchFor])

  return {
    data: result?.data ?? null,
    loading: key !== null && (result?.key !== key || reloading),
    error: result?.key === key ? result.error : null,
    reload,
  }
}

export function useHouseholdList(params: { q: string; status: HouseholdStatus | 'ALL'; page: number }) {
  const key = JSON.stringify(params)
  return useLoadable(key, () =>
    householdsApi.list({ page: params.page, pageSize: 20, status: params.status, q: params.q.trim() || undefined }),
  )
}

export function useHouseholdDetail(id: number | null) {
  return useLoadable(id === null ? null : String(id), () => householdsApi.get(id!))
}

/** Tổng số hộ đang ở và tổng diện tích; `version` đổi thì tải lại (sau khi thêm hoặc ngừng quản lý hộ). */
export function useActiveHouseholdTotals(version = 0) {
  return useLoadable(`totals-${version}`, fetchActiveHouseholdTotals)
}
