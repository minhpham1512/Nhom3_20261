import React, { useDeferredValue, useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, House, User } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import {
  PageHeader,
  SearchInput,
  SectionNotice,
  SegmentedControl,
  StatusBadge,
  type BadgeTone,
} from '../../components/BlueMoonUI'
import { formatArea, HOUSEHOLD_STATUS_LABEL, MEMBER_STATUS_META } from '../households/householdsApi'
import { foldText, SEARCH_PAGE_SIZE, type SearchItem, type SearchType, useSearch } from './searchApi'

/** Một dòng kết quả, dùng chung cho dữ liệu thật và dữ liệu demo. */
interface ResultRow {
  key: string
  kind: 'HOUSEHOLD' | 'MEMBER'
  title: string
  meta: string
  badge: { tone: BadgeTone; label: string }
  to: string
}

const TYPE_OPTIONS: { value: SearchType; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'HOUSEHOLD', label: 'Hộ' },
  { value: 'MEMBER', label: 'Nhân khẩu' },
]

const memberMeta = (apartmentCode: string | undefined, relationship: string, identity: string | null | undefined) =>
  [`Căn ${apartmentCode ?? '—'}`, relationship, identity ? `CCCD ${identity}` : null].filter(Boolean).join(' · ')

function toRow(item: SearchItem): ResultRow {
  if (item.resultType === 'HOUSEHOLD') {
    return {
      key: `h-${item.id}`,
      kind: 'HOUSEHOLD',
      title: item.apartmentCode,
      meta: `Chủ hộ: ${item.headOfHouseholdName || '—'} · ${formatArea(item.areaM2)}`,
      badge: { tone: item.status === 'DANG_O' ? 'success' : 'neutral', label: HOUSEHOLD_STATUS_LABEL[item.status] },
      to: `/households/${item.id}`,
    }
  }
  const status = MEMBER_STATUS_META[item.status]
  return {
    key: `m-${item.id}`,
    kind: 'MEMBER',
    title: item.fullName,
    meta: memberMeta(item.apartmentCode, item.relationshipToHead, item.identityNumber),
    badge: { tone: status.tone, label: status.label },
    to: `/households/${item.householdId}`,
  }
}

/** Kết quả tìm kiếm: GET /api/search khi đăng nhập thật, lọc dữ liệu mẫu ở chế độ demo (US23). */
export const SearchPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const type = (TYPE_OPTIONS.some((o) => o.value === params.get('type')) ? params.get('type') : 'ALL') as SearchType
  const page = Math.max(1, Number(params.get('page')) || 1)
  // Gõ tiếp thì kết quả cũ vẫn hiện, không gọi API ở mỗi phím một cách gấp gáp.
  const deferredQ = useDeferredValue(q)

  const update = (patch: { q?: string; type?: SearchType; page?: number }) => {
    const next = { q, type, page: 1, ...patch }
    const sp = new URLSearchParams()
    if (next.q) sp.set('q', next.q)
    if (next.type !== 'ALL') sp.set('type', next.type)
    if (next.page > 1) sp.set('page', String(next.page))
    setParams(sp, { replace: true })
  }

  const live = useLiveResults(liveMode ? deferredQ : '', type, page)
  const demo = useDemoResults(liveMode ? '' : deferredQ, type, page)
  const result = liveMode ? live : demo

  const pageCount = Math.max(1, Math.ceil(result.total / SEARCH_PAGE_SIZE))
  const hasQuery = q.trim() !== ''

  return (
    <>
      <PageHeader title="Tìm kiếm" subtitle={hasQuery && !result.loading ? `${result.total} kết quả` : undefined} />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Loại kết quả"
            value={type}
            onChange={(v) => update({ type: v })}
            options={TYPE_OPTIONS}
          />
          <SearchInput
            ariaLabel="Từ khóa tìm kiếm"
            value={q}
            onChange={(v) => update({ q: v })}
            placeholder="Mã căn, họ tên hoặc CCCD…"
            className="sm:w-[340px]"
          />
        </div>

        <ul aria-label="Kết quả tìm kiếm" aria-busy={result.loading} className="m-0 list-none p-0">
          {result.rows.map((r) => {
            const Icon = r.kind === 'HOUSEHOLD' ? House : User
            return (
              <li key={r.key}>
                <button
                  type="button"
                  onClick={() => navigate(r.to)}
                  className="flex min-h-[56px] w-full items-center gap-[14px] border-0 border-b border-[var(--line-row)] bg-[var(--bg-surface)] px-[16px] py-[8px] text-left transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
                >
                  <span className="flex h-[32px] w-[32px] shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)]">
                    <Icon className="h-[16px] w-[16px]" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span
                      className={
                        r.kind === 'HOUSEHOLD'
                          ? 'font-mono-code text-[14px] font-semibold text-[var(--text-primary)]'
                          : 'truncate text-[14px] font-semibold text-[var(--text-primary)]'
                      }
                    >
                      {r.title}
                    </span>
                    <span className="truncate text-[13px] text-[var(--text-secondary)]">{r.meta}</span>
                  </span>
                  <StatusBadge tone={r.badge.tone}>{r.badge.label}</StatusBadge>
                  <ChevronRight className="h-[14px] w-[14px] shrink-0 text-[#A7AEBB]" />
                </button>
              </li>
            )
          })}
        </ul>

        <SectionNotice
          state={{ loading: result.loading && result.rows.length === 0, error: result.error, forbidden: false }}
          empty={!result.loading && result.rows.length === 0}
          emptyText={hasQuery ? 'Không tìm thấy hộ hoặc nhân khẩu nào khớp với từ khóa.' : 'Nhập mã căn, họ tên hoặc số CCCD để tìm.'}
        />

        {pageCount > 1 && (
          <div className="flex items-center justify-end gap-[8px] border-t border-[var(--line-divider)] px-[14px] py-[10px] text-[13px]">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => update({ page: page - 1 })}
              className="h-[32px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Trước
            </button>
            <span className="text-[var(--text-secondary)] tabular-nums">
              {page}/{pageCount}
            </span>
            <button
              type="button"
              disabled={page >= pageCount}
              onClick={() => update({ page: page + 1 })}
              className="h-[32px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sau
            </button>
          </div>
        )}
      </section>
    </>
  )
}

interface Results {
  rows: ResultRow[]
  total: number
  loading: boolean
  error: string | null
}

function useLiveResults(q: string, type: SearchType, page: number): Results {
  const res = useSearch(q, type, page)
  return {
    rows: (res.data?.items ?? []).map(toRow),
    total: res.data?.total ?? 0,
    loading: res.loading,
    error: res.error,
  }
}

/** Chế độ demo: lọc hộ và nhân khẩu mẫu theo cùng quy tắc với backend (không dấu, một phần). */
function useDemoResults(q: string, type: SearchType, page: number): Results {
  const { households } = useBlueMoon()
  const { user } = useAuth()
  const isAccountant = user?.role === 'KE_TOAN'

  const all = useMemo<ResultRow[]>(() => {
    const needle = foldText(q.trim())
    if (!needle) return []
    const has = (s: string) => foldText(s).includes(needle)

    const householdRows: ResultRow[] =
      type === 'MEMBER'
        ? []
        : households
            .filter((h) => has(h.apartmentCode) || has(h.headOfHouseholdName))
            .map((h) => ({
              key: `h-${h.id}`,
              kind: 'HOUSEHOLD',
              title: h.apartmentCode,
              meta: `Chủ hộ: ${h.headOfHouseholdName} · ${formatArea(h.areaM2)}`,
              badge: { tone: 'success', label: HOUSEHOLD_STATUS_LABEL[h.status] },
              to: `/households/${h.apartmentCode}`,
            }))

    const memberRows: ResultRow[] =
      type === 'HOUSEHOLD'
        ? []
        : households.flatMap((h) =>
            h.members
              .filter((m) => {
                const id = /^\d+$/.test(m.identityNumber) ? m.identityNumber : ''
                const idMatch = /^\d+$/.test(needle) && (isAccountant ? id === needle : id.includes(needle))
                return has(m.fullName) || idMatch
              })
              .map((m) => {
                const id = /^\d+$/.test(m.identityNumber) ? m.identityNumber : null
                const shownId = id && isAccountant ? `${'*'.repeat(id.length - 4)}${id.slice(-4)}` : id
                const status = MEMBER_STATUS_META[m.status]
                return {
                  key: `m-${m.id}`,
                  kind: 'MEMBER' as const,
                  title: m.fullName,
                  meta: memberMeta(h.apartmentCode, m.relationshipToHead, shownId),
                  badge: { tone: status.tone, label: status.label },
                  to: `/households/${h.apartmentCode}`,
                }
              }),
          )

    return [...householdRows, ...memberRows]
  }, [households, q, type, isAccountant])

  const start = (page - 1) * SEARCH_PAGE_SIZE
  return { rows: all.slice(start, start + SEARCH_PAGE_SIZE), total: all.length, loading: false, error: null }
}
