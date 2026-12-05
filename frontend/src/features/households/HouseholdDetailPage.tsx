import React, { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { LiveHouseholdDetailPage } from './LiveHouseholdDetailPage'
import { BILLING_MONTHS } from '../bluemoon/seed'
import { formatMoney } from '../bluemoon/format'
import { KpiStrip, PageHeader, StatusBadge } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'

type DetailTab = 'members' | 'temp' | 'debt'

const RES_BADGE = {
  TT: { label: 'Thường trú', tone: 'neutral' as const },
  TR: { label: 'Tạm trú', tone: 'info' as const },
  TV: { label: 'Tạm vắng', tone: 'warning' as const },
}

/** Đăng nhập thật dùng API; chế độ demo dùng dữ liệu mẫu. */
export const HouseholdDetailPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  return liveMode ? <LiveHouseholdDetailPage /> : <DemoHouseholdDetailPage />
}

const DemoHouseholdDetailPage: React.FC = () => {
  const { apartmentCode } = useParams<{ apartmentCode: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { byApartment, households, openCollectDrawer } = useBlueMoon()

  const initialTab = searchParams.get('tab')
  const [activeTab, setActiveTab] = useState<DetailTab>(() =>
    initialTab === 'temp' || initialTab === 'debt' ? initialTab : 'members',
  )

  const household = (apartmentCode && byApartment[apartmentCode.toUpperCase()]) || households[0]
  if (!household) return null

  const tempMembers = household.members.filter((m) => m.resCode !== 'TT')

  const tabs: { key: DetailTab; label: string; count: number }[] = [
    { key: 'members', label: 'Nhân khẩu', count: household.members.length },
    { key: 'temp', label: 'Tạm trú / tạm vắng', count: tempMembers.length },
    { key: 'debt', label: 'Công nợ', count: household.outstandingItems.length },
  ]

  return (
    <>
      <PageHeader
        title={`Căn ${household.apartmentCode}`}
        subtitle={`Chủ hộ ${household.headOfHouseholdName} · tòa ${household.tower} · chuyển đến ${household.moveInDate}`}
        breadcrumb={{
          parentLabel: 'Hộ & cư dân',
          onBack: () => navigate('/households'),
          currentLabel: household.apartmentCode,
        }}
        actions={[
          {
            label: 'Thu tiền',
            primary: true,
            onClick: () => openCollectDrawer(household.apartmentCode),
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Diện tích',
            value: `${household.areaM2} m²`,
            sub: `tầng ${household.floor}`,
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Phí mỗi kỳ',
            value: formatMoney(household.areaM2 * 12000),
            sub: '12.000 đ/m²',
            icon: CircleCheck,
            tone: 'success',
          },
          {
            label: 'Còn nợ',
            value: household.totalDebt > 0 ? formatMoney(household.totalDebt) : '0 đ',
            sub:
              household.overduePeriodCount > 0 && household.oldestOverdueMonthIndex !== null
                ? `từ kỳ ${BILLING_MONTHS[household.oldestOverdueMonthIndex]}/2026`
                : 'không có nợ quá hạn',
            icon: Clock,
            tone: 'warning',
            valueTone: household.totalDebt > 0 ? 'danger' : 'success',
          },
          {
            label: 'Nhân khẩu',
            value: `${household.members.length} người`,
            sub:
              tempMembers.length > 0
                ? `${tempMembers.length} tạm trú / tạm vắng`
                : 'đều thường trú',
            icon: TriangleAlert,
            tone: 'danger',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div
          role="tablist"
          aria-label="Thông tin hộ"
          className="flex gap-[4px] overflow-x-auto border-b border-[var(--line-divider)] px-[12px]"
        >
          {tabs.map((t) => {
            const on = activeTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setActiveTab(t.key)}
                className={cn(
                  'h-[46px] shrink-0 border-0 bg-transparent px-[10px] text-[14px] font-semibold whitespace-nowrap transition-colors',
                  on ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]',
                )}
                style={{ boxShadow: on ? 'inset 0 -2px 0 #1A4EBA' : 'none' }}
              >
                {t.label}{' '}
                <span className="text-[12px] text-[var(--text-muted)]">{t.count}</span>
              </button>
            )
          })}
        </div>

        {activeTab === 'members' && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse">
              <thead>
                <tr className="bg-[var(--bg-table-header)]">
                  <th
                    scope="col"
                    className="h-[36px] px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                  >
                    Họ tên
                  </th>
                  <th
                    scope="col"
                    className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                  >
                    Quan hệ
                  </th>
                  <th
                    scope="col"
                    className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                  >
                    Ngày sinh
                  </th>
                  <th
                    scope="col"
                    className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                  >
                    Số CCCD
                  </th>
                  <th
                    scope="col"
                    className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                  >
                    Cư trú
                  </th>
                </tr>
              </thead>
              <tbody>
                {household.members.map((m) => {
                  const res = RES_BADGE[m.resCode]
                  return (
                    <tr key={m.id}>
                      <td className="h-[46px] border-t border-[var(--line-row)] px-[16px] text-[14px] font-semibold text-[var(--text-primary)]">
                        {m.fullName}
                      </td>
                      <td className="border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]">
                        {m.relationshipToHead}
                      </td>
                      <td className="border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]">
                        {m.dateOfBirth}
                      </td>
                      <td className="font-mono-code border-t border-[var(--line-row)] px-[16px] text-[13px] text-[var(--text-primary)]">
                        {m.identityNumber}
                      </td>
                      <td className="border-t border-[var(--line-row)] px-[16px]">
                        <StatusBadge tone={res.tone}>{res.label}</StatusBadge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'temp' && (
          <div>
            {tempMembers.length > 0 ? (
              tempMembers.map((m) => {
                const res = RES_BADGE[m.resCode]
                return (
                  <div
                    key={m.id}
                    className="grid min-h-[52px] grid-cols-[110px_minmax(0,1fr)_200px] items-center gap-[12px] border-b border-[var(--line-row)] px-[16px] py-[8px] text-[14px]"
                  >
                    <span>
                      <StatusBadge tone={res.tone}>{res.label}</StatusBadge>
                    </span>
                    <span>
                      <b className="font-semibold text-[var(--text-primary)]">{m.fullName}</b> ·{' '}
                      <span className="text-[var(--text-secondary)]">{m.reason}</span>
                    </span>
                    <span className="text-right text-[13px] text-[var(--text-secondary-strong)]">
                      {m.range}
                    </span>
                  </div>
                )
              })
            ) : (
              <p className="m-0 px-[18px] py-[28px] text-[14px] text-[var(--text-secondary)]">
                Hộ chưa có khai báo tạm trú hay tạm vắng.
              </p>
            )}
          </div>
        )}

        {activeTab === 'debt' && (
          <div>
            {household.outstandingItems.length > 0 ? (
              household.outstandingItems.map((d) => (
                <div
                  key={d.id}
                  className="grid h-[46px] grid-cols-[minmax(0,1fr)_100px_110px_140px] items-center gap-[12px] border-b border-[var(--line-row)] px-[16px] text-[14px]"
                >
                  <span className="text-[var(--text-primary)]">{d.feeName}</span>
                  <span className="text-[var(--text-secondary-strong)]">Kỳ {d.monthLabel}</span>
                  <span>
                    <StatusBadge tone={d.statusCode === 'T' ? 'warning' : 'danger'}>
                      {d.statusCode === 'T' ? 'Nộp thiếu' : 'Chưa nộp'}
                    </StatusBadge>
                  </span>
                  <span className="text-right font-semibold text-[var(--text-primary)] tabular-nums">
                    {formatMoney(d.remainAmount)}
                  </span>
                </div>
              ))
            ) : (
              <p className="m-0 px-[18px] py-[28px] text-[14px] font-semibold text-[var(--success-text)]">
                Đã nộp đủ tất cả các khoản.
              </p>
            )}
          </div>
        )}
      </section>
    </>
  )
}
