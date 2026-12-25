import React, { useDeferredValue, useState } from 'react'
import type { Vehicle, VehicleType } from '@shared'
import { PageHeader, SearchInput, SectionNotice, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { LiveOnlyNotice, Pager } from '../../components/ListUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { useAuth } from '../auth/useAuth'
import { isoToDisplay } from '../bluemoon/liveData'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { useLoadable } from '../households/householdsApi'
import { CancelVehicleDrawer, RegisterVehicleDrawer } from './VehicleDrawers'
import { VEHICLE_LABEL, VEHICLE_TYPES, vehiclesApi } from './vehiclesApi'

type ActiveFilter = 'ACTIVE' | 'CANCELLED' | 'ALL'

const PAGE_SIZE = 20
const TH = 'px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]'
const TD = 'border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]'

/** Gửi xe (US28): Cán bộ cư dân và Admin đăng ký/hủy; Kế toán và Trưởng BQT chỉ xem. */
export const VehiclesPage: React.FC = () => {
  const { user } = useAuth()
  const { flash, liveMode } = useBlueMoon()
  const canWrite = user?.role === 'CAN_BO_CU_DAN' || user?.role === 'ADMIN'

  const [filter, setFilter] = useState<ActiveFilter>('ACTIVE')
  const [type, setType] = useState<VehicleType | ''>('')
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [page, setPage] = useState(1)
  const [registering, setRegistering] = useState(false)
  const [cancelling, setCancelling] = useState<Vehicle | null>(null)

  const params = {
    active: filter === 'ALL' ? undefined : filter === 'ACTIVE',
    vehicleType: type || undefined,
    search: deferredSearch.trim() || undefined,
    page,
    pageSize: PAGE_SIZE,
  }
  const list = useLoadable(liveMode ? `vehicles-${JSON.stringify(params)}` : null, () => vehiclesApi.list(params))
  const items = list.data?.items ?? []

  const changeFilter = (fn: () => void) => {
    fn()
    setPage(1)
  }

  if (!liveMode) return <LiveOnlyNotice />

  return (
    <>
      <PageHeader
        title="Gửi xe"
        subtitle={list.data ? `${list.data.total} xe` : undefined}
        actions={canWrite ? [{ label: 'Đăng ký xe', primary: true, onClick: () => setRegistering(true) }] : []}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Lọc trạng thái gửi xe"
            value={filter}
            onChange={(v) => changeFilter(() => setFilter(v))}
            options={[
              { value: 'ACTIVE', label: 'Đang gửi' },
              { value: 'CANCELLED', label: 'Đã hủy' },
              { value: 'ALL', label: 'Tất cả' },
            ]}
          />
          <div className="flex flex-wrap items-center gap-[8px]">
            <select
              aria-label="Lọc loại xe"
              value={type}
              onChange={(e) => changeFilter(() => setType(e.target.value as VehicleType | ''))}
              className={cn(INPUT_CLASS, 'h-[34px]')}
            >
              <option value="">Mọi loại xe</option>
              {VEHICLE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {VEHICLE_LABEL[t]}
                </option>
              ))}
            </select>
            <SearchInput
              ariaLabel="Tìm biển số hoặc căn"
              value={search}
              onChange={(v) => changeFilter(() => setSearch(v))}
              placeholder="Tìm biển số, căn…"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse" aria-busy={list.loading}>
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th scope="col" className={`h-[36px] ${TH}`}>Căn</th>
                <th scope="col" className={TH}>Biển số</th>
                <th scope="col" className={TH}>Loại xe</th>
                <th scope="col" className={TH}>Gửi từ</th>
                <th scope="col" className={TH}>Ghi chú</th>
                <th scope="col" className={TH}>Trạng thái</th>
                <th scope="col">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((v) => (
                <tr key={v.id}>
                  <td className={`h-[46px] font-mono-code font-semibold ${TD}`}>{v.apartmentCode}</td>
                  <td className={`font-mono-code ${TD}`}>{v.plateNumber}</td>
                  <td className={TD}>{VEHICLE_LABEL[v.vehicleType]}</td>
                  <td className={`tabular-nums ${TD}`}>{isoToDisplay(v.registeredAt)}</td>
                  <td className={TD}>{v.note || '—'}</td>
                  <td className={TD}>
                    <StatusBadge tone={v.active ? 'success' : 'neutral'}>
                      {v.cancelledAt ? `Hủy từ ${isoToDisplay(v.cancelledAt)}` : 'Đang gửi'}
                    </StatusBadge>
                  </td>
                  <td className={`text-right ${TD}`}>
                    {canWrite && v.active && (
                      <button
                        type="button"
                        aria-label={`Hủy gửi xe ${v.plateNumber}`}
                        onClick={() => setCancelling(v)}
                        className="h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
                      >
                        Hủy gửi
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <SectionNotice
          state={{ loading: list.loading && !list.data, error: list.error, forbidden: false }}
          empty={!list.loading && items.length === 0}
          emptyText="Không có xe nào."
        />
        <Pager page={page} pageSize={PAGE_SIZE} total={list.data?.total ?? 0} onChange={setPage} />
      </section>

      {registering && (
        <RegisterVehicleDrawer
          onClose={() => setRegistering(false)}
          onSaved={(v) => {
            setRegistering(false)
            flash(`Đã đăng ký xe ${v.plateNumber} cho căn ${v.apartmentCode}`)
            void list.reload()
          }}
        />
      )}
      {cancelling && (
        <CancelVehicleDrawer
          vehicle={cancelling}
          onClose={() => setCancelling(null)}
          onSaved={(v) => {
            setCancelling(null)
            flash(`Đã hủy gửi xe ${v.plateNumber}`)
            void list.reload()
          }}
        />
      )}
    </>
  )
}
