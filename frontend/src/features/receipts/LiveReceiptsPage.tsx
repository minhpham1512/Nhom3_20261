import React, { useState } from 'react'
import { CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import type { ReceiptStatus } from '@shared'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney, formatShortTrieu } from '../bluemoon/format'
import { KpiStrip, PageHeader, SectionNotice, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { CollectDrawer, GenerateDuesDrawer, ReceiptDetailDrawer } from './ReceiptDrawers'
import { currentMonth, dateTimeDisplay, monthLabel, useMonthSummary, useReceiptList } from './receiptsApi'

type StatusFilter = ReceiptStatus | 'ALL'
type Drawer = { type: 'collect' } | { type: 'generate' } | { type: 'receipt'; id: number } | null

const PAGE_SIZE = 20
const GRID = 'grid-cols-[150px_140px_minmax(0,1fr)_minmax(0,1fr)_140px_100px]'
const PAGE_BUTTON =
  'h-[32px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50'

/** Trang Phiếu thu khi đăng nhập thật: GET /api/receipts, thu phí, lập danh sách kỳ. */
export const LiveReceiptsPage: React.FC = () => {
  const { user } = useAuth()
  const { flash } = useBlueMoon()
  const canWrite = user?.role === 'ADMIN' || user?.role === 'KE_TOAN'

  const [month, setMonth] = useState(currentMonth())
  const [status, setStatus] = useState<StatusFilter>('ALL')
  const [page, setPage] = useState(1)
  const [drawer, setDrawer] = useState<Drawer>(null)
  // Tăng sau mỗi lần thu, hủy hoặc lập kỳ để bảng và thẻ KPI tải lại
  const [version, setVersion] = useState(0)
  const refresh = () => setVersion((v) => v + 1)

  const list = useReceiptList({ month, status, page, version })
  const summary = useMonthSummary(month, version)
  const items = list.data?.items ?? []
  const total = list.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const kpi = (fn: (s: NonNullable<typeof summary.data>) => string) => (summary.data ? fn(summary.data) : summary.error ? '—' : '…')

  return (
    <>
      <PageHeader
        title="Phiếu thu"
        subtitle={month ? `kỳ ${monthLabel(month)}` : 'mọi kỳ'}
        actions={
          canWrite
            ? [
                { label: 'Lập danh sách kỳ', onClick: () => setDrawer({ type: 'generate' }) },
                { label: 'Thu phí', primary: true, onClick: () => setDrawer({ type: 'collect' }) },
              ]
            : []
        }
      />

      <KpiStrip
        items={[
          {
            label: 'Phiếu hợp lệ',
            value: kpi((s) => String(s.validCount)),
            sub: kpi((s) => `${s.cancelledCount} phiếu đã hủy`),
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Đã thu',
            value: kpi((s) => formatShortTrieu(s.collected)),
            sub: 'theo ngày thu trong kỳ',
            icon: CircleCheck,
            tone: 'success',
            subTone: 'success',
          },
          {
            label: 'Còn phải thu',
            value: kpi((s) => formatShortTrieu(s.outstandingAmount)),
            sub: kpi((s) => `${s.outstandingHouseholds} hộ chưa nộp đủ kỳ này`),
            icon: TriangleAlert,
            tone: 'danger',
          },
          {
            label: 'Kỳ',
            value: month ? monthLabel(month) : '—',
            sub: 'đổi kỳ ở ô bên dưới',
            icon: Clock,
            tone: 'warning',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Lọc trạng thái phiếu"
            value={status}
            onChange={(v) => {
              setStatus(v)
              setPage(1)
            }}
            options={[
              { value: 'ALL', label: 'Tất cả' },
              { value: 'HOP_LE', label: 'Hợp lệ' },
              { value: 'DA_HUY', label: 'Đã hủy' },
            ]}
          />
          <input
            type="month"
            aria-label="Kỳ thu"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value)
              setPage(1)
            }}
            className={cn(INPUT_CLASS, 'h-[34px]')}
          />
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Phiếu thu" aria-busy={list.loading} className="min-w-[860px]">
            <div
              role="row"
              className={`grid h-[36px] ${GRID} items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]`}
            >
              <span>Số phiếu</span>
              <span>Ngày thu</span>
              <span>Căn · người nộp</span>
              <span>Người thu</span>
              <span className="text-right">Số tiền</span>
              <span>Trạng thái</span>
            </div>

            {items.map((r) => {
              const cancelled = r.status === 'DA_HUY'
              return (
                <button
                  key={r.id}
                  type="button"
                  role="row"
                  onClick={() => setDrawer({ type: 'receipt', id: r.id })}
                  className={`grid h-[44px] w-full ${GRID} items-center gap-[12px] border-0 border-b border-[var(--line-row)] bg-[var(--bg-surface)] px-[16px] text-left text-[14px] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]`}
                >
                  <b className="font-mono-code text-[12px] font-semibold text-[var(--text-primary)]">{r.receiptNumber}</b>
                  <span className="text-[13px] text-[var(--text-secondary-strong)] tabular-nums">{dateTimeDisplay(r.paidAt)}</span>
                  <span className="truncate text-[var(--text-primary)]">
                    <b className="font-mono-code text-[13px] font-semibold">{r.apartmentCode}</b> · {r.payerName}
                  </span>
                  <span className="truncate text-[13px] text-[var(--text-secondary-strong)]">{r.collectedByName}</span>
                  <span
                    className={cn(
                      'text-right font-semibold tabular-nums',
                      cancelled ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]',
                    )}
                  >
                    {formatMoney(r.totalAmount)}
                  </span>
                  <span>
                    <StatusBadge tone={cancelled ? 'neutral' : 'success'}>{cancelled ? 'Đã hủy' : 'Hợp lệ'}</StatusBadge>
                  </span>
                </button>
              )
            })}

            <SectionNotice
              state={{ loading: list.loading && !list.data, error: list.error, forbidden: false }}
              empty={!list.loading && items.length === 0}
              emptyText="Chưa có phiếu thu nào trong kỳ này."
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--line-divider)] px-[16px] py-[8px] text-[12px] text-[var(--text-secondary)]">
          <span>{total} phiếu</span>
          {pageCount > 1 && (
            <div className="flex items-center gap-[8px] text-[13px]">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={PAGE_BUTTON}>
                Trước
              </button>
              <span className="tabular-nums">
                {page}/{pageCount}
              </span>
              <button type="button" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)} className={PAGE_BUTTON}>
                Sau
              </button>
            </div>
          )}
        </div>
      </section>

      {drawer?.type === 'generate' && (
        <GenerateDuesDrawer
          onClose={() => setDrawer(null)}
          onDone={(r) => {
            setDrawer(null)
            setMonth(r.month)
            refresh()
            flash(
              r.createdCount > 0
                ? `Kỳ ${monthLabel(r.month)}: đã lập ${r.createdCount} khoản phải nộp${r.skippedCount ? `, bỏ qua ${r.skippedCount} khoản đã có` : ''}`
                : `Kỳ ${monthLabel(r.month)} đã được lập đầy đủ từ trước`,
            )
          }}
        />
      )}
      {drawer?.type === 'collect' && (
        <CollectDrawer
          onClose={() => setDrawer(null)}
          onCreated={(r) => {
            refresh()
            flash(`Đã tạo ${r.receiptNumber} · ${formatMoney(r.totalAmount)}`)
            setDrawer({ type: 'receipt', id: r.id })
          }}
        />
      )}
      {drawer?.type === 'receipt' && (
        <ReceiptDetailDrawer
          receiptId={drawer.id}
          canWrite={canWrite}
          onClose={() => setDrawer(null)}
          onChanged={() => {
            refresh()
            flash('Đã hủy phiếu thu')
          }}
        />
      )}
    </>
  )
}
