import React from 'react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney } from '../bluemoon/format'
import { PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'

export const CampaignsPage: React.FC = () => {
  const { campaigns, openCampaignDrawer, openDonateDrawer, liveMode, liveStatus, flash } = useBlueMoon()
  const openCount = campaigns.filter((c) => c.open).length

  return (
    <>
      <PageHeader
        title="Đợt đóng góp"
        subtitle={`${openCount} đợt đang mở`}
        actions={[
          {
            label: 'Tạo đợt mới',
            primary: true,
            onClick: openCampaignDrawer,
          },
        ]}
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
                const pct = `${Math.min(100, ((count ?? 0) / 96) * 100)}%`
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
                          aria-label={count === null ? 'Chưa có dữ liệu căn tham gia' : `${count} trên 96 căn tham gia`}
                          className="h-[6px] flex-1 overflow-hidden rounded-full bg-[var(--bg-segmented)]"
                        >
                          <div className="h-full bg-[#1A4EBA]" style={{ width: pct }} />
                        </div>
                        <span className="text-[13px] whitespace-nowrap text-[var(--text-primary)] tabular-nums">
                          {count === null ? '—' : `${count}/96`}
                        </span>
                      </div>
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] font-semibold whitespace-nowrap text-[var(--text-primary)] tabular-nums">
                      {c.totalCollected === null ? '—' : formatMoney(c.totalCollected)}
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px]">
                      <StatusBadge tone={c.open ? 'info' : 'neutral'}>
                        {c.open ? 'Đang mở' : 'Đã kết thúc'}
                      </StatusBadge>
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-right">
                      {c.open && (
                        <button
                          type="button"
                          onClick={() =>
                            liveMode
                              ? flash('Backend chưa có API ghi nhận đóng góp, chưa ghi nhận được.')
                              : openDonateDrawer(c.index)
                          }
                          className="h-[30px] rounded-[8px] border border-[var(--primary-border)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold whitespace-nowrap text-[var(--primary-text)] hover:bg-[var(--bg-surface-subtle)]"
                        >
                          Ghi nhận
                        </button>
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
    </>
  )
}
