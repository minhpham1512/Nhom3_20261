import React, { useDeferredValue, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronRight, House, Ruler, Users } from 'lucide-react'
import type { HouseholdStatus } from '@shared'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { isoToDisplay } from '../bluemoon/liveData'
import { KpiStrip, PageHeader, SearchInput, SectionNotice, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { formatArea, HOUSEHOLD_STATUS_LABEL, useActiveHouseholdTotals, useHouseholdList } from './householdsApi'
import { CreateHouseholdDrawer } from './HouseholdDrawers'
import { ImportHouseholdsDrawer } from './ImportHouseholdsDrawer'

type StatusFilter = HouseholdStatus | 'ALL'

const PAGE_SIZE = 20
const GRID = 'grid-cols-[96px_minmax(180px,1.6fr)_110px_120px_130px_20px]'

/** Trang Hộ & cư dân khi đăng nhập thật: dữ liệu từ GET /api/households. */
export const LiveHouseholdsPage: React.FC = () => {
  const { user } = useAuth()
  const { flash } = useBlueMoon()
  const navigate = useNavigate()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'CAN_BO_CU_DAN'

  const [status, setStatus] = useState<StatusFilter>('DANG_O')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  // ?action=create | import (từ thao tác nhanh ở Tổng quan) mở sẵn ngăn tương ứng.
  const [searchParams] = useSearchParams()
  const action = canWrite ? searchParams.get('action') : null
  const [creating, setCreating] = useState(action === 'create')
  const [importing, setImporting] = useState(action === 'import')
  // Tăng sau khi nhập file để tải lại các thẻ tổng số hộ, tổng diện tích
  const [totalsVersion, setTotalsVersion] = useState(0)
  // Gõ tìm kiếm không gọi API ở từng phím một cách gấp gáp.
  const deferredQuery = useDeferredValue(query)

  const list = useHouseholdList({ q: deferredQuery, status, page })
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const totals = useActiveHouseholdTotals(totalsVersion)
  const totalsText = (fn: (t: { count: number; areaM2: number }) => string) => (totals.data ? fn(totals.data) : totals.error ? '—' : '…')

  const changeFilter = (fn: () => void) => {
    fn()
    setPage(1)
  }

  return (
    <>
      <PageHeader
        title="Hộ & cư dân"
        subtitle={list.data ? `${total} hộ ${status === 'DANG_O' ? 'đang ở' : status === 'DA_CHUYEN_DI' ? 'đã chuyển đi' : 'trong hồ sơ'}` : undefined}
        actions={
          canWrite
            ? [
                { label: 'Nhập Excel', onClick: () => setImporting(true) },
                { label: 'Thêm hộ', primary: true, onClick: () => setCreating(true) },
              ]
            : []
        }
      />

      <KpiStrip
        items={[
          {
            label: 'Hộ đang ở',
            value: totalsText((t) => String(t.count)),
            sub: 'mỗi căn tối đa một hộ đang ở',
            icon: House,
            tone: 'primary',
          },
          {
            label: 'Tổng diện tích',
            value: totalsText((t) => formatArea(t.areaM2)),
            sub: 'cơ sở tính phí dịch vụ theo m²',
            icon: Ruler,
            tone: 'success',
          },
          {
            label: 'Diện tích trung bình',
            value: totalsText((t) => (t.count > 0 ? formatArea(Math.round((t.areaM2 / t.count) * 10) / 10) : '—')),
            sub: 'mỗi hộ đang ở',
            icon: Users,
            tone: 'warning',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Lọc trạng thái hộ"
            value={status}
            onChange={(v) => changeFilter(() => setStatus(v))}
            options={[
              { value: 'DANG_O', label: 'Đang ở' },
              { value: 'DA_CHUYEN_DI', label: 'Đã chuyển đi' },
              { value: 'ALL', label: 'Tất cả' },
            ]}
          />
          <SearchInput
            ariaLabel="Tìm hộ"
            value={query}
            onChange={(v) => changeFilter(() => setQuery(v))}
            placeholder="Tìm căn, mã hộ khẩu, tên nhân khẩu…"
          />
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Danh sách hộ" aria-busy={list.loading} className="min-w-[680px]">
            <div
              role="row"
              className={`grid h-[36px] ${GRID} items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]`}
            >
              <span>Căn</span>
              <span>Chủ hộ</span>
              <span className="text-right">Diện tích</span>
              <span>Chuyển đến</span>
              <span>Trạng thái</span>
              <span />
            </div>

            {items.map((h) => (
              <button
                key={h.id}
                type="button"
                role="row"
                onClick={() => navigate(`/households/${h.id}`)}
                className={`grid h-[46px] w-full ${GRID} items-center gap-[12px] border-0 border-b border-[var(--line-row)] bg-[var(--bg-surface)] px-[16px] text-left text-[14px] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]`}
              >
                <b className="font-mono-code text-[13px] font-semibold text-[var(--text-primary)]">{h.apartmentCode}</b>
                <span className="truncate text-[var(--text-primary)]">{h.headOfHouseholdName || '—'}</span>
                <span className="text-right text-[var(--text-secondary-strong)] tabular-nums">{formatArea(h.areaM2)}</span>
                <span className="text-[var(--text-secondary-strong)] tabular-nums">{isoToDisplay(h.moveInDate)}</span>
                <span>
                  <StatusBadge tone={h.status === 'DANG_O' ? 'success' : 'neutral'}>{HOUSEHOLD_STATUS_LABEL[h.status]}</StatusBadge>
                </span>
                <ChevronRight className="h-[14px] w-[14px] text-[#A7AEBB]" />
              </button>
            ))}

            <SectionNotice
              state={{ loading: list.loading && !list.data, error: list.error, forbidden: false }}
              empty={!list.loading && items.length === 0}
              emptyText={query.trim() ? 'Không có hộ nào khớp với từ khóa.' : 'Chưa có hộ nào.'}
            />
          </div>
        </div>

        {pageCount > 1 && (
          <div className="flex items-center justify-end gap-[8px] border-t border-[var(--line-divider)] px-[14px] py-[10px] text-[13px]">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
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
              onClick={() => setPage((p) => p + 1)}
              className="h-[32px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Sau
            </button>
          </div>
        )}
      </section>

      {importing && (
        <ImportHouseholdsDrawer
          onClose={() => setImporting(false)}
          onImported={(r) => {
            flash(`Đã nhập ${r.successRows}/${r.totalRows} dòng${r.errorRows ? `, bỏ qua ${r.errorRows} dòng lỗi` : ''}`)
            void list.reload()
            setTotalsVersion((v) => v + 1)
          }}
        />
      )}

      {creating && (
        <CreateHouseholdDrawer
          onClose={() => setCreating(false)}
          onCreated={(h) => {
            setCreating(false)
            flash(`Đã thêm hộ căn ${h.apartmentCode}`)
            navigate(`/households/${h.id}`)
          }}
        />
      )}
    </>
  )
}
