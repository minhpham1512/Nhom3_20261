import React, { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileDown, FileSpreadsheet, House, HousePlus, LogIn, LogOut, Search, Truck } from 'lucide-react'
import type { ResidenceRecord } from '@shared'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { getInitials } from '../bluemoon/format'
import { householdsApi, useLoadable } from '../households/householdsApi'
import { RESIDENCE_TYPE_LABEL, residencyApi } from '../residency/residencyApi'
import { KpiStrip, PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'
import { reveal, useReveal } from '../../lib/reveal'

/** Số ngày tới hạn được coi là "sắp hết hạn". */
const EXPIRING_DAYS = 30
const PAGE_SIZE = 100

interface ResidentOverview {
  activeHouseholds: number
  movedOutHouseholds: number
  /** householdId → mã căn hộ, để mở hồ sơ hộ từ bản ghi tạm trú/tạm vắng. */
  apartmentById: Map<number, string>
  currentRecords: ResidenceRecord[]
}

/** Tải hết các trang của một danh sách phân trang. */
async function fetchAllPages<T>(
  fetchPage: (page: number) => Promise<{ total: number; items: T[] }>,
): Promise<{ total: number; items: T[] }> {
  const items: T[] = []
  let total = 0
  for (let page = 1; ; page += 1) {
    const data = await fetchPage(page)
    items.push(...data.items)
    total = data.total
    if (page * PAGE_SIZE >= data.total || data.items.length === 0) break
  }
  return { total, items }
}

async function fetchResidentOverview(): Promise<ResidentOverview> {
  const [active, movedOut, records] = await Promise.all([
    fetchAllPages((page) => householdsApi.list({ page, pageSize: PAGE_SIZE, status: 'DANG_O' })),
    householdsApi.list({ page: 1, pageSize: 1, status: 'DA_CHUYEN_DI' }),
    fetchAllPages((page) => residencyApi.listRecords({ currentOnly: true, page, pageSize: PAGE_SIZE })),
  ])
  return {
    activeHouseholds: active.total,
    movedOutHouseholds: movedOut.total,
    apartmentById: new Map(active.items.map((h) => [h.id, h.apartmentCode])),
    currentRecords: records.items,
  }
}

/** Ngày hôm nay (giờ máy) dạng YYYY-MM-DD, cùng định dạng với startDate/endDate của API. */
function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Số ngày từ hôm nay đến `isoDate` (0 = hết hạn hôm nay). */
function daysUntil(isoDate: string): number {
  const ms = Date.parse(`${isoDate}T00:00:00`) - Date.parse(`${todayIso()}T00:00:00`)
  return Math.round(ms / 86_400_000)
}

/** 2026-12-31 → 31/12/2026 */
const formatDate = (isoDate: string) => isoDate.split('-').reverse().join('/')

/**
 * Tổng quan của Cán bộ quản lý cư dân: hộ khẩu, nhân khẩu, tạm trú/tạm vắng.
 * Không có số liệu tài chính (vai trò này không được xem phần thu phí).
 */
export const ResidentOfficerDashboard: React.FC = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  useReveal(rootRef)
  const { liveMode, households } = useBlueMoon()

  // Chế độ demo không có dữ liệu tạm trú/tạm vắng: chỉ hiện số hộ mẫu.
  const overview = useLoadable(liveMode ? 'resident-overview' : null, fetchResidentOverview)
  const data = overview.data

  // Một người có thể có nhiều bản ghi còn hiệu lực (gia hạn): mỗi người + loại chỉ giữ bản ghi hết hạn muộn nhất.
  const latestByPerson = new Map<string, ResidenceRecord>()
  // Chỉ giữ bản ghi của hộ đang ở. Backend (currentOnly) đã lọc điều này; giữ thêm ở đây cho chắc,
  // và vì nút "Hồ sơ" cần mã căn của hộ đang ở.
  for (const r of (data?.currentRecords ?? []).filter((x) => data?.apartmentById.has(x.householdId))) {
    const key = `${r.memberId}-${r.type}`
    const prev = latestByPerson.get(key)
    if (!prev || r.endDate > prev.endDate) latestByPerson.set(key, r)
  }
  const records = [...latestByPerson.values()]
  const tamTru = records.filter((r) => r.type === 'TAM_TRU').length
  const tamVang = records.filter((r) => r.type === 'TAM_VANG').length
  const expiring = records
    .map((r) => ({ record: r, days: daysUntil(r.endDate) }))
    .filter((x) => x.days >= 0 && x.days <= EXPIRING_DAYS)
    .sort((a, b) => a.days - b.days)

  const num = (v: number | undefined) => (v === undefined ? (overview.loading ? '…' : '—') : String(v))
  const activeHouseholds = liveMode ? data?.activeHouseholds : households.length

  const quickActions = [
    {
      icon: HousePlus,
      title: 'Thêm hộ mới',
      sub: 'Khai báo hộ và chủ hộ',
      tintClass: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
      onClick: () => navigate('/households?action=create'),
    },
    {
      icon: FileSpreadsheet,
      title: 'Nhập từ Excel',
      sub: 'Nhiều hộ và nhân khẩu một lần',
      tintClass: 'bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]',
      onClick: () => navigate('/households?action=import'),
    },
    {
      icon: LogIn,
      title: 'Đăng ký tạm trú / tạm vắng',
      sub: 'Mở hồ sơ hộ rồi chọn mục Tạm trú, tạm vắng',
      tintClass: 'bg-[var(--kpi-warning-bg)] text-[var(--kpi-warning-ink)]',
      onClick: () => navigate('/households'),
    },
    {
      icon: FileDown,
      title: 'Xuất báo cáo cư dân',
      sub: 'Hộ, nhân khẩu, tạm trú / tạm vắng (Excel)',
      tintClass: 'bg-[var(--kpi-success-bg)] text-[var(--kpi-success-ink)]',
      onClick: () => navigate('/reports'),
    },
    {
      icon: Search,
      title: 'Tìm cư dân',
      sub: 'Theo tên, CCCD hoặc mã căn',
      tintClass: 'bg-[var(--primary-tint)] text-[var(--primary-text)]',
      onClick: () => navigate('/search'),
    },
  ]

  return (
    <div ref={rootRef} className="contents">
      <PageHeader
        title="Tổng quan"
        subtitle={`Quản lý cư dân · ${user?.fullName ?? 'Cán bộ cư dân'}`}
        actions={[
          { label: 'Mở Hộ & cư dân', onClick: () => navigate('/households') },
          { label: 'Thêm hộ', primary: true, onClick: () => navigate('/households?action=create') },
        ]}
      />

      {liveMode && overview.error && <SectionNotice state={{ loading: false, error: overview.error, forbidden: false }} />}

      <div {...reveal('up')}>
        <KpiStrip
          items={[
            { label: 'Hộ đang ở', value: num(activeHouseholds), sub: 'trong chung cư', icon: House, tone: 'primary' },
            {
              label: 'Đang tạm trú',
              value: liveMode ? num(data ? tamTru : undefined) : '—',
              sub: 'người, còn hiệu lực',
              icon: LogIn,
              tone: 'success',
            },
            {
              label: 'Đang tạm vắng',
              value: liveMode ? num(data ? tamVang : undefined) : '—',
              sub: 'người, còn hiệu lực',
              icon: LogOut,
              tone: 'warning',
            },
            {
              label: 'Hộ đã chuyển đi',
              value: liveMode ? num(data?.movedOutHouseholds) : '—',
              sub: 'hồ sơ vẫn được lưu',
              icon: Truck,
              tone: 'danger',
            },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-start gap-[24px]">
        {/* Cột chính: tạm trú/tạm vắng sắp hết hạn */}
        <section
          {...reveal('up', 80)}
          className="flex min-w-0 flex-[999_1_520px] flex-col overflow-hidden rounded-[10px] bg-[var(--bg-surface)]"
        >
          <div className="flex h-[56px] items-center justify-between gap-[12px] px-[20px]">
            <h2 className="m-0 text-[16px] font-semibold text-[var(--text-primary)]">
              Sắp hết hạn · {EXPIRING_DAYS} ngày tới
            </h2>
            <button
              type="button"
              onClick={() => navigate('/households')}
              className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
            >
              Mở Hộ & cư dân
            </button>
          </div>

          {!liveMode ? (
            <p className="m-0 border-t border-[var(--line-divider)] px-[20px] py-[22px] text-[14px] text-[var(--text-secondary)]">
              Chế độ demo chưa có dữ liệu tạm trú, tạm vắng.
            </p>
          ) : overview.loading && !data ? (
            <p className="m-0 border-t border-[var(--line-divider)] px-[20px] py-[22px] text-[14px] text-[var(--text-secondary)]">
              Đang tải…
            </p>
          ) : expiring.length === 0 ? (
            <p className="m-0 border-t border-[var(--line-divider)] px-[20px] py-[22px] text-[14px] text-[var(--text-secondary)]">
              Không có tạm trú, tạm vắng nào hết hạn trong {EXPIRING_DAYS} ngày tới.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[560px]">
                {expiring.map(({ record: r, days }) => {
                  const apartment = data?.apartmentById.get(r.householdId)
                  return (
                    <div
                      key={r.id}
                      className="flex min-h-[58px] items-center gap-[12px] border-t border-[var(--line-divider)] px-[20px] py-[10px] text-[14px]"
                    >
                      <span className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[var(--primary-tint)] text-[12px] font-semibold text-[var(--primary-text)]">
                        {getInitials(r.personName)}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[var(--text-primary)]">{r.personName}</span>
                        <span className="text-[12px] text-[var(--text-secondary)]">
                          {apartment ? `Căn ${apartment} · ` : ''}đến {formatDate(r.endDate)}
                        </span>
                      </span>
                      <span className="w-[90px] shrink-0">
                        <StatusBadge pill tone={r.type === 'TAM_TRU' ? 'info' : 'neutral'}>
                          {RESIDENCE_TYPE_LABEL[r.type]}
                        </StatusBadge>
                      </span>
                      <span
                        className={cn(
                          'w-[90px] shrink-0 text-right text-[13px] font-semibold tabular-nums',
                          days <= 7 ? 'text-[var(--danger-text)]' : 'text-[var(--warning-text)]',
                        )}
                      >
                        {days === 0 ? 'Hôm nay' : `Còn ${days} ngày`}
                      </span>
                      <button
                        type="button"
                        disabled={!apartment}
                        onClick={() => apartment && navigate(`/households/${apartment}`)}
                        className="h-[34px] w-[72px] shrink-0 rounded-[10px] border border-[var(--primary-border)] bg-[var(--bg-surface)] text-[13px] font-semibold text-[var(--primary-text)] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)] disabled:opacity-50"
                      >
                        Hồ sơ
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </section>

        {/* Cột phải: thao tác nhanh */}
        <aside
          {...reveal('left', 150)}
          aria-label="Thao tác nhanh"
          className="flex min-w-0 flex-[1_1_280px] flex-col gap-[10px] rounded-[13px] bg-[var(--bg-surface)] px-[20px] py-[24px]"
        >
          <h2 className="m-0 mb-[4px] text-[15px] font-semibold text-[var(--text-secondary-strong)]">Thao tác nhanh</h2>
          {quickActions.map((q) => {
            const Icon = q.icon
            return (
              <button
                key={q.title}
                type="button"
                onClick={q.onClick}
                className="flex items-center gap-[12px] rounded-[16px] border-0 bg-[var(--bg-surface-subtle)] px-[14px] py-[12px] text-left transition-[background-color] duration-150 hover:bg-[var(--bg-surface-hover-2)]"
              >
                <span
                  className={cn('flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[12px]', q.tintClass)}
                >
                  <Icon className="h-[17px] w-[17px]" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                  <span className="text-[13px] font-semibold text-[var(--text-primary)]">{q.title}</span>
                  <span className="text-[12px] text-[var(--text-secondary)]">{q.sub}</span>
                </span>
              </button>
            )
          })}
        </aside>
      </div>
    </div>
  )
}
