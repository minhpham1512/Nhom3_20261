import React from 'react'
import { useNavigate } from 'react-router-dom'
import { Car, House, Users, Wallet } from 'lucide-react'
import { KpiStrip, PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { LiveOnlyNotice } from '../../components/ListUI'
import { useAuth } from '../auth/useAuth'
import { formatMoney } from '../bluemoon/format'
import { isoToDisplay } from '../bluemoon/liveData'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatArea, MEMBER_STATUS_META, useLoadable } from '../households/householdsApi'
import { DueRow, ResidentSection, ROW_CLASS } from './ResidentUI'
import { VEHICLE_LABEL } from '../vehicles/vehiclesApi'
import { residentApi } from './residentApi'

/** Trang chủ của cư dân / người thuê: chỉ xem, chỉ hộ của mình. */
export const ResidentHomePage: React.FC = () => {
  const { user } = useAuth()
  const { liveMode } = useBlueMoon()
  const navigate = useNavigate()
  const key = liveMode && user ? String(user.id) : null
  const household = useLoadable(key && `my-household-${key}`, residentApi.household)
  const dues = useLoadable(key && `my-outstanding-${key}`, () =>
    residentApi.dues({ outstandingOnly: true, pageSize: 100 }),
  )

  if (!liveMode) return <LiveOnlyNotice />

  const h = household.data
  const debt = dues.data?.items.reduce((sum, d) => sum + d.amountRemaining, 0)

  return (
    <>
      <PageHeader
        title={h ? `Căn ${h.apartmentCode}` : 'Nhà của tôi'}
        subtitle={`Xin chào, ${user?.fullName ?? 'cư dân'}`}
        actions={[{ label: 'Xem phí & phiếu thu', primary: true, onClick: () => navigate('/my-payments') }]}
      />

      {h?.status === 'DA_CHUYEN_DI' && (
        <p role="status" className="m-0 rounded-[10px] bg-[var(--bg-surface)] p-[16px] text-[14px] text-[var(--warning-text)]">
          Hộ này đã chuyển đi. Bạn vẫn xem được các khoản phí trước đây.
        </p>
      )}

      <KpiStrip
        items={[
          {
            label: 'Còn phải nộp',
            value: debt === undefined ? '—' : formatMoney(debt),
            sub: dues.data ? (dues.data.total ? `${dues.data.total} khoản` : 'đã nộp đủ') : '',
            icon: Wallet,
            tone: debt ? 'danger' : 'success',
            valueTone: debt ? 'danger' : 'default',
          },
          { label: 'Diện tích', value: h ? formatArea(h.areaM2) : '—', sub: h ? `Chủ hộ: ${h.headOfHouseholdName ?? '—'}` : '', icon: House, tone: 'primary' },
          { label: 'Người trong hộ', value: h ? String(h.members.length) : '—', sub: h ? `Chuyển đến ${isoToDisplay(h.moveInDate)}` : '', icon: Users, tone: 'primary' },
          { label: 'Xe đang gửi', value: h ? String(h.vehicles.length) : '—', sub: '', icon: Car, tone: 'warning' },
        ]}
      />

      <ResidentSection title="Khoản còn phải nộp">
        {dues.data?.items.map((d) => <DueRow key={d.id} due={d} />)}
        <SectionNotice
          state={{ loading: dues.loading && !dues.data, error: dues.error, forbidden: false }}
          empty={dues.data?.items.length === 0}
          emptyText="Bạn đã nộp đủ các khoản phí."
        />
      </ResidentSection>

      <div className="flex flex-wrap items-start gap-[16px]">
        <ResidentSection title="Người trong hộ" className="min-w-0 flex-[1_1_320px]">
          {h?.members.map((m) => (
            <div key={m.id} className={ROW_CLASS}>
              <span className="flex min-w-0 flex-col">
                <span>{m.fullName}</span>
                <span className="text-[12px] text-[var(--text-secondary)]">{m.relationshipToHead}</span>
              </span>
              <StatusBadge pill tone={MEMBER_STATUS_META[m.status].tone}>
                {MEMBER_STATUS_META[m.status].label}
              </StatusBadge>
            </div>
          ))}
          <SectionNotice
            state={{ loading: household.loading && !h, error: household.error, forbidden: false }}
            empty={h?.members.length === 0}
          />
        </ResidentSection>

        <ResidentSection title="Xe đang gửi" className="min-w-0 flex-[1_1_320px]">
          {h?.vehicles.map((v) => (
            <div key={v.id} className={ROW_CLASS}>
              <span className="flex min-w-0 flex-col">
                <span className="font-mono-code">{v.plateNumber}</span>
                <span className="text-[12px] text-[var(--text-secondary)]">
                  Gửi từ {isoToDisplay(v.registeredAt)}
                </span>
              </span>
              <StatusBadge pill tone="neutral">
                {VEHICLE_LABEL[v.vehicleType]}
              </StatusBadge>
            </div>
          ))}
          <SectionNotice
            state={{ loading: household.loading && !h, error: household.error, forbidden: false }}
            empty={h?.vehicles.length === 0}
            emptyText="Chưa có xe nào đang gửi."
          />
        </ResidentSection>
      </div>
    </>
  )
}
