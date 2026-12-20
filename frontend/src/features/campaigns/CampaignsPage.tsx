import React, { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon, type ComputedCampaignRow } from '../bluemoon/useBlueMoon'
import { formatMoney } from '../bluemoon/format'
import { PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { ContributionListDrawer, RecordContributionDrawer } from './ContributionDrawers'

type LiveDrawer = { type: 'record' | 'list'; campaign: ComputedCampaignRow } | null

const ACTION_BUTTON =
  'h-[30px] rounded-[8px] border border-[var(--primary-border)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold whitespace-nowrap text-[var(--primary-text)] hover:bg-[var(--bg-surface-subtle)]'

export const CampaignsPage: React.FC = () => {
  const { campaigns, openCampaignDrawer, openDonateDrawer, liveMode, liveStatus, flash, householdTotals, reloadCampaigns } =
    useBlueMoon()
  const { user } = useAuth()
  const canRecord = user?.role === 'KE_TOAN'
  const [liveDrawer, setLiveDrawer] = useState<LiveDrawer>(null)
  const openCount = campaigns.filter((c) => c.open).length
  // Mẫu số của thanh "Căn tham gia": số hộ đang ở thật khi đăng nhập thật, 96 căn ở dữ liệu mẫu
  const totalUnits = liveMode ? (householdTotals?.count ?? null) : 96

  return (
    <>
      <PageHeader
        title="Đợt đóng góp"
        subtitle={`${openCount} đợt đang mở`}
        actions={
          !liveMode || canRecord
            ? [
                {
                  label: 'Tạo đợt mới',
                  primary: true,
                  onClick: openCampaignDrawer,
                },
              ]
            : []
        }
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th
                  scope="col"
                  className="h-[36px] px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Đợt
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Thời gian
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Căn tham gia
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Đã nhận
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Trạng thái
                </th>
                <th scope="col">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => {
                const count = c.participatingCount
                const pct = `${totalUnits ? Math.min(100, ((count ?? 0) / totalUnits) * 100) : 0}%`
                const unitsText = totalUnits === null ? '' : `/${totalUnits}`
                return (
                  <tr key={c.id}>
                    <td className="h-[52px] border-t border-[var(--line-row)] px-[16px] text-[14px] font-semibold text-[var(--text-primary)]">
                      {c.name}
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-[13px] whitespace-nowrap text-[var(--text-secondary-strong)]">
                      {c.fromDate} – {c.toDate}
                    </td>
                    <td className="min-w-[200px] border-t border-[var(--line-row)] px-[16px]">
                      <div className="flex items-center gap-[10px]">
                        <div
                          role="img"
                          aria-label={count === null ? 'Chưa có dữ liệu căn tham gia' : `${count}${unitsText ? ` trên ${totalUnits}` : ''} căn tham gia`}
                          className="h-[6px] flex-1 overflow-hidden rounded-full bg-[var(--bg-segmented)]"
                        >
                          <div className="h-full bg-[#1A4EBA]" style={{ width: pct }} />
                        </div>
                        <span className="text-[13px] whitespace-nowrap text-[var(--text-primary)] tabular-nums">
                          {count === null ? '—' : `${count}${unitsText}`}
                        </span>
                      </div>
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] font-semibold whitespace-nowrap text-[var(--text-primary)] tabular-nums">
                      {c.totalCollected === null ? '—' : formatMoney(c.totalCollected)}
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px]">
                      <StatusBadge tone={c.open ? 'info' : c.status === 'UPCOMING' ? 'warning' : 'neutral'}>
                        {c.open ? 'Đang mở' : c.status === 'UPCOMING' ? 'Sắp diễn ra' : 'Đã kết thúc'}
                      </StatusBadge>
                    </td>
                    <td className="space-x-[8px] border-t border-[var(--line-row)] px-[16px] text-right whitespace-nowrap">
                      {liveMode ? (
                        <>
                          <button type="button" onClick={() => setLiveDrawer({ type: 'list', campaign: c })} className={ACTION_BUTTON}>
                            Danh sách
                          </button>
                          {/* Đợt đã kết thúc vẫn ghi nhận được sau khi xác nhận; đợt chưa bắt đầu thì không */}
                          {canRecord && c.status !== 'UPCOMING' && (
                            <button type="button" onClick={() => setLiveDrawer({ type: 'record', campaign: c })} className={ACTION_BUTTON}>
                              Ghi nhận
                            </button>
                          )}
                        </>
                      ) : (
                        c.open && (
                          <button type="button" onClick={() => openDonateDrawer(c.index)} className={ACTION_BUTTON}>
                            Ghi nhận
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {liveMode && (
          <SectionNotice
            state={liveStatus.campaigns}
            forbiddenText="Vai trò của bạn không được xem danh sách đợt đóng góp."
            empty={campaigns.length === 0}
            emptyText="Chưa có đợt đóng góp nào."
          />
        )}
      </section>

      {liveDrawer?.type === 'record' && (
        <RecordContributionDrawer
          campaign={liveDrawer.campaign}
          onClose={() => setLiveDrawer(null)}
          onSaved={(c) => {
            setLiveDrawer(null)
            flash(`Đã ghi nhận ${formatMoney(c.amount)} cho căn ${c.apartmentCode ?? `#${c.householdId}`}`)
            void reloadCampaigns()
          }}
        />
      )}
      {liveDrawer?.type === 'list' && (
        <ContributionListDrawer
          campaign={liveDrawer.campaign}
          canWrite={canRecord}
          onClose={() => setLiveDrawer(null)}
          onChanged={() => {
            flash('Đã hủy khoản đóng góp')
            void reloadCampaigns()
          }}
        />
      )}
    </>
  )
}
