import React, { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, House, Ruler, Users } from 'lucide-react'
import type { Member } from '@shared'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { isoToDisplay, todayIso } from '../bluemoon/liveData'
import { KpiStrip, PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { formatArea, HOUSEHOLD_STATUS_LABEL, householdsApi, MEMBER_STATUS_META, useHouseholdDetail } from './householdsApi'
import { EditHouseholdDrawer, MemberDrawer, StopManagingDrawer } from './HouseholdDrawers'
import { MemberEventsDrawer, ResidenceRecordDrawer } from '../residency/ResidencyDrawers'
import { RESIDENCE_TYPE_LABEL, useHouseholdResidenceRecords } from '../residency/residencyApi'
import { PaymentHistorySection } from '../receipts/PaymentHistorySection'

type DrawerKind =
  | { type: 'edit' }
  | { type: 'stop' }
  | { type: 'member'; member?: Member }
  | { type: 'events'; member: Member }
  | { type: 'residence' }
  | null

const TH = 'px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]'
const LINK_BUTTON = 'border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline'
const TD = 'border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]'

/**
 * Đường dẫn cũ (dữ liệu mẫu, các trang Công nợ / Sổ thu) dùng mã căn: /households/12A05.
 * Tìm hộ đang ở của căn đó rồi chuyển sang /households/<id>.
 */
const ApartmentRedirect: React.FC<{ apartmentCode: string }> = ({ apartmentCode }) => {
  const navigate = useNavigate()
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let cancelled = false
    householdsApi
      .list({ apartmentCode, status: 'DANG_O', pageSize: 1 })
      .then((r) => {
        if (cancelled) return
        if (r.items[0]) navigate(`/households/${r.items[0].id}`, { replace: true })
        else setMissing(true)
      })
      .catch(() => {
        if (!cancelled) setMissing(true)
      })
    return () => {
      cancelled = true
    }
  }, [apartmentCode, navigate])

  return (
    <SectionNotice
      state={{ loading: !missing, error: null, forbidden: false }}
      empty={missing}
      emptyText={`Căn ${apartmentCode} hiện không có hộ đang ở.`}
    />
  )
}

/** Hồ sơ hộ khi đăng nhập thật: GET /api/households/{id}. */
export const LiveHouseholdDetailPage: React.FC = () => {
  const { apartmentCode: param = '' } = useParams<{ apartmentCode: string }>()
  const id = /^\d+$/.test(param) ? Number(param) : null
  if (id === null) return <ApartmentRedirect apartmentCode={param.toUpperCase()} />
  return <HouseholdView key={id} id={id} />
}

const HouseholdView: React.FC<{ id: number }> = ({ id }) => {
  const { user } = useAuth()
  const { flash } = useBlueMoon()
  const navigate = useNavigate()
  const detail = useHouseholdDetail(id)
  const [drawer, setDrawer] = useState<DrawerKind>(null)
  const [recordsVersion, setRecordsVersion] = useState(0)
  const records = useHouseholdResidenceRecords(id, recordsVersion)

  const h = detail.data
  const active = h?.status === 'DANG_O'
  const canWrite = (user?.role === 'ADMIN' || user?.role === 'CAN_BO_CU_DAN') && active
  // Kế toán không được xem nhân khẩu: backend lược bỏ mảng members.
  const members = h?.members
  const residing = members?.filter((m) => m.status !== 'DA_CHUYEN_DI' && m.status !== 'DA_QUA_DOI') ?? []
  const away = residing.filter((m) => m.status === 'TAM_TRU' || m.status === 'TAM_VANG').length
  const close = () => setDrawer(null)

  const goBack = () => navigate('/households')

  if (!h) {
    return (
      <>
        <PageHeader title="Hồ sơ hộ" breadcrumb={{ parentLabel: 'Hộ & cư dân', onBack: goBack, currentLabel: `#${id}` }} />
        <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
          <SectionNotice state={{ loading: detail.loading, error: detail.error, forbidden: false }} />
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={`Căn ${h.apartmentCode}`}
        subtitle={`Chủ hộ ${h.headOfHouseholdName || '—'} · chuyển đến ${isoToDisplay(h.moveInDate)}`}
        breadcrumb={{ parentLabel: 'Hộ & cư dân', onBack: goBack, currentLabel: h.apartmentCode }}
        rightExtra={!active ? <StatusBadge tone="neutral">{HOUSEHOLD_STATUS_LABEL[h.status]}</StatusBadge> : undefined}
        actions={
          canWrite
            ? [
                { label: 'Ngừng quản lý', onClick: () => setDrawer({ type: 'stop' }) },
                { label: 'Sửa hộ', onClick: () => setDrawer({ type: 'edit' }) },
                ...(members ? [{ label: 'Thêm nhân khẩu', primary: true, onClick: () => setDrawer({ type: 'member' }) }] : []),
              ]
            : []
        }
      />

      <KpiStrip
        items={[
          { label: 'Diện tích', value: formatArea(h.areaM2), sub: 'dùng tính phí dịch vụ', icon: Ruler, tone: 'primary' },
          {
            label: 'Nhân khẩu',
            value: members ? `${residing.length} người` : '—',
            sub: members ? (away > 0 ? `${away} tạm trú / tạm vắng` : 'đều thường trú') : 'vai trò này không xem nhân khẩu',
            icon: Users,
            tone: 'success',
          },
          { label: 'Chuyển đến', value: isoToDisplay(h.moveInDate), sub: 'ngày bắt đầu ở', icon: CalendarDays, tone: 'warning' },
          { label: 'Trạng thái', value: HOUSEHOLD_STATUS_LABEL[h.status], sub: `mã hộ #${h.id}`, icon: House, tone: 'danger' },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between border-b border-[var(--line-divider)] px-[18px] py-[12px]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
            Nhân khẩu {members && <span className="text-[12px] font-normal text-[var(--text-muted)]">{members.length}</span>}
          </h2>
          {detail.loading && <span className="text-[12px] text-[var(--text-secondary)]">Đang cập nhật…</span>}
        </div>

        {!members ? (
          <SectionNotice state={{ loading: false, error: null, forbidden: true }} forbiddenText="Vai trò Kế toán không xem được danh sách nhân khẩu." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="bg-[var(--bg-table-header)]">
                  <th scope="col" className={`h-[36px] ${TH}`}>Họ tên</th>
                  <th scope="col" className={TH}>Quan hệ</th>
                  <th scope="col" className={TH}>Ngày sinh</th>
                  <th scope="col" className={TH}>Giới tính</th>
                  <th scope="col" className={TH}>Số CCCD</th>
                  <th scope="col" className={TH}>Cư trú</th>
                  <th scope="col" className={TH} aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const st = MEMBER_STATUS_META[m.status]
                  const gone = m.status === 'DA_CHUYEN_DI' || m.status === 'DA_QUA_DOI'
                  return (
                    <tr key={m.id} className={gone ? 'opacity-60' : undefined}>
                      <td className={`h-[46px] font-semibold ${TD}`}>{m.fullName}</td>
                      <td className={TD}>{m.relationshipToHead}</td>
                      <td className={`${TD} tabular-nums`}>{isoToDisplay(m.dateOfBirth)}</td>
                      <td className={TD}>{m.gender}</td>
                      <td className={`font-mono-code ${TD} text-[13px]`}>{m.identityNumber || '—'}</td>
                      <td className={TD}>
                        <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                      </td>
                      <td className={`${TD} space-x-[12px] text-right whitespace-nowrap`}>
                        <button type="button" onClick={() => setDrawer({ type: 'events', member: m })} className={LINK_BUTTON}>
                          Biến động
                        </button>
                        {canWrite && !gone && (
                          <button type="button" onClick={() => setDrawer({ type: 'member', member: m })} className={LINK_BUTTON}>
                            Sửa
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <SectionNotice empty={members.length === 0} emptyText="Hộ chưa có nhân khẩu." />
          </div>
        )}
        {detail.error && <SectionNotice state={{ loading: false, error: detail.error, forbidden: false }} />}
      </section>

      {members && (
        <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--line-divider)] px-[18px] py-[12px]">
            <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
              Tạm trú / tạm vắng{' '}
              {records.data && <span className="text-[12px] font-normal text-[var(--text-muted)]">{records.data.total}</span>}
            </h2>
            {canWrite && (
              <button type="button" onClick={() => setDrawer({ type: 'residence' })} className={LINK_BUTTON}>
                Đăng ký
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr className="bg-[var(--bg-table-header)]">
                  <th scope="col" className={`h-[36px] ${TH}`}>Loại</th>
                  <th scope="col" className={TH}>Họ tên</th>
                  <th scope="col" className={TH}>Thời gian</th>
                  <th scope="col" className={TH}>Lý do</th>
                  <th scope="col" className={TH}>Địa chỉ</th>
                  <th scope="col" className={TH}>Hiệu lực</th>
                </tr>
              </thead>
              <tbody>
                {(records.data?.items ?? []).map((r) => {
                  const today = todayIso()
                  const state = r.endDate < today ? 'Hết hạn' : r.startDate > today ? 'Sắp tới' : 'Đang hiệu lực'
                  return (
                    <tr key={r.id}>
                      <td className={`h-[44px] ${TD}`}>
                        <StatusBadge tone={r.type === 'TAM_TRU' ? 'info' : 'warning'}>{RESIDENCE_TYPE_LABEL[r.type]}</StatusBadge>
                      </td>
                      <td className={`font-semibold ${TD}`}>{r.personName}</td>
                      <td className={`${TD} tabular-nums`}>
                        {isoToDisplay(r.startDate)} – {isoToDisplay(r.endDate)}
                      </td>
                      <td className={TD}>{r.reason}</td>
                      <td className={TD}>{r.destinationOrPermanentAddress || '—'}</td>
                      <td className={TD}>
                        <StatusBadge tone={state === 'Đang hiệu lực' ? 'success' : 'neutral'}>{state}</StatusBadge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <SectionNotice
              state={{ loading: records.loading && !records.data, error: records.error, forbidden: false }}
              empty={!records.loading && records.data?.items.length === 0}
              emptyText="Chưa có đăng ký tạm trú hoặc tạm vắng."
            />
          </div>
        </section>
      )}

      {(user?.role === 'ADMIN' || user?.role === 'KE_TOAN' || user?.role === 'TRUONG_BQT') && (
        <PaymentHistorySection householdId={h.id} canWrite={user?.role === 'ADMIN' || user?.role === 'KE_TOAN'} />
      )}

      {drawer?.type === 'edit' && (
        <EditHouseholdDrawer
          household={h}
          onClose={close}
          onSaved={() => {
            close()
            flash('Đã lưu thông tin hộ')
            void detail.reload()
          }}
        />
      )}
      {drawer?.type === 'stop' && (
        <StopManagingDrawer
          household={h}
          onClose={close}
          onDone={() => {
            close()
            flash(`Đã ngừng quản lý hộ căn ${h.apartmentCode}`)
            void detail.reload()
          }}
        />
      )}
      {drawer?.type === 'events' && members && (
        <MemberEventsDrawer
          member={drawer.member}
          householdMembers={members}
          canWrite={canWrite}
          onClose={close}
          onSaved={(message) => {
            close()
            flash(message)
            void detail.reload()
          }}
        />
      )}
      {drawer?.type === 'residence' && members && (
        <ResidenceRecordDrawer
          householdId={h.id}
          householdMembers={members}
          onClose={close}
          onSaved={(message) => {
            close()
            flash(message)
            setRecordsVersion((v) => v + 1)
            void detail.reload()
          }}
        />
      )}
      {drawer?.type === 'member' && (
        <MemberDrawer
          householdId={h.id}
          apartmentCode={h.apartmentCode}
          member={drawer.member}
          onClose={close}
          onSaved={(m) => {
            close()
            flash(drawer.member ? `Đã lưu nhân khẩu ${m.fullName}` : `Đã thêm nhân khẩu ${m.fullName}`)
            void detail.reload()
          }}
        />
      )}
    </>
  )
}
