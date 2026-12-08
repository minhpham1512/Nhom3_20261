import type { HouseholdSearchResult, MemberSearchResult, SearchResponse } from '@shared'
import { api } from '../../lib/client'
import { useLoadable } from '../households/householdsApi'

export type SearchType = 'ALL' | 'HOUSEHOLD' | 'MEMBER'
export type SearchItem = HouseholdSearchResult | MemberSearchResult

export const SEARCH_PAGE_SIZE = 20

/** Chữ thường, bỏ dấu tiếng Việt (đ → d): dùng cho tìm kiếm trên dữ liệu demo. */
export function foldText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
}

/* ---------- Gọi API (doc/swagger.yaml, US23) ---------- */

export const searchApi = {
  search: (params: { q: string; type: SearchType; page: number; pageSize: number }) =>
    api.get<SearchResponse>('/search', { params }).then((r) => r.data),
}

/** q rỗng thì không gọi API. */
export function useSearch(q: string, type: SearchType, page: number) {
  const query = q.trim()
  return useLoadable(query ? JSON.stringify([query, type, page]) : null, () =>
    searchApi.search({ q: query, type, page, pageSize: SEARCH_PAGE_SIZE }),
  )
}
