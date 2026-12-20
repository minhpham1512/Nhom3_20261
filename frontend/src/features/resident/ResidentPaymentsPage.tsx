import React, { useState } from 'react'
import { PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'
import { LiveOnlyNotice, Pager } from '../../components/ListUI'
import { useAuth } from '../auth/useAuth'
import { formatMoney } from '../bluemoon/format'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { useLoadable } from '../households/householdsApi'
import { dateTimeDisplay, monthLabel } from '../receipts/receiptsApi'
import { DueRow, ResidentSection, ROW_CLASS } from './ResidentUI'
import { residentApi } from './residentApi'

const PAGE_SIZE = 20

/** Toàn bộ khoản phí và phiếu thu của hộ mình. */
export const ResidentPaymentsPage: React.FC = () => {
  const { user } = useAuth()
  const { liveMode } = useBlueMoon()
  const [duePage, setDuePage] = useState(1)
  const [receiptPage, setReceiptPage] = useState(1)
  const key = liveMode && user ? String(user.id) : null
  const dues = useLoadable(key && `my-dues-${key}-${duePage}`, () =>
    residentApi.dues({ page: duePage, pageSize: PAGE_SIZE }),
  )
  const receipts = useLoadable(key && `my-receipts-${key}-${receiptPage}`, () =>
    residentApi.receipts({ page: receiptPage, pageSize: PAGE_SIZE }),
  )

  if (!liveMode) return <LiveOnlyNotice />

  return (
    <>
      <PageHeader title="Phí & phiếu thu" subtitle="Các khoản phí và phiếu thu của hộ bạn" />

      <ResidentSection title="Khoản phí theo kỳ">
        {dues.data?.items.map((d) => <DueRow key={d.id} due={d} />)}
        <SectionNotice
          state={{ loading: dues.loading && !dues.data, error: dues.error, forbidden: false }}
          empty={dues.data?.items.length === 0}
          emptyText="Chưa có khoản phí nào."
        />
        <Pager page={duePage} pageSize={PAGE_SIZE} total={dues.data?.total ?? 0} onChange={setDuePage} />
      </ResidentSection>

      <ResidentSection title="Phiếu thu">
        {receipts.data?.items.map((r) => (
          <div key={r.id} className={ROW_CLASS}>
            <span className="flex min-w-0 flex-col">
              <span className="font-mono-code">{r.receiptNumber}</span>
              <span className="text-[12px] text-[var(--text-secondary)]">
                {dateTimeDisplay(r.paidAt)} · {r.items.map((i) => `${i.feeName} ${i.month ? monthLabel(i.month) : ''}`).join(', ')}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-[12px]">
              <b className={`font-semibold tabular-nums ${r.status === 'DA_HUY' ? 'line-through opacity-60' : ''}`}>
                {formatMoney(r.totalAmount)}
              </b>
              <StatusBadge pill tone={r.status === 'DA_HUY' ? 'neutral' : 'success'}>
                {r.status === 'DA_HUY' ? 'Đã hủy' : 'Đã thu'}
              </StatusBadge>
            </span>
          </div>
        ))}
        <SectionNotice
          state={{ loading: receipts.loading && !receipts.data, error: receipts.error, forbidden: false }}
          empty={receipts.data?.items.length === 0}
          emptyText="Chưa có phiếu thu nào."
        />
        <Pager page={receiptPage} pageSize={PAGE_SIZE} total={receipts.data?.total ?? 0} onChange={setReceiptPage} />
      </ResidentSection>
    </>
  )
}
