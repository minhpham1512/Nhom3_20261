import React, { useMemo, useState } from 'react'
import { CircleCheck, Clock, TriangleAlert, Wallet } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney, formatShortTrieu } from '../bluemoon/format'
import { KpiStrip, PageHeader, SegmentedControl, StatusBadge } from '../../components/BlueMoonUI'
import { cn } from '../../lib/cn'
import { LiveReceiptsPage } from './LiveReceiptsPage'

type ReceiptFilter = 'all' | 'ok' | 'x'

/** Đăng nhập thật dùng API; chế độ demo dùng dữ liệu mẫu. */
export const ReceiptsPage: React.FC = () => {
  const { liveMode } = useBlueMoon()
  return liveMode ? <LiveReceiptsPage /> : <DemoReceiptsPage />
}

const DemoReceiptsPage: React.FC = () => {
  const { receipts, validReceipts, openReceiptDrawer, flash } = useBlueMoon()
  const [filter, setFilter] = useState<ReceiptFilter>('all')
  const [limit, setLimit] = useState(25)

  const validTotal = useMemo(
    () => validReceipts.reduce((sum, r) => sum + r.totalAmount, 0),
    [validReceipts],
  )
  const cashReceipts = useMemo(
    () => validReceipts.filter((r) => r.method === 'Tiền mặt'),
    [validReceipts],
  )
  const cashTotal = useMemo(
    () => cashReceipts.reduce((sum, r) => sum + r.totalAmount, 0),
    [cashReceipts],
  )

  const filtered = useMemo(() => {
    if (filter === 'ok') return receipts.filter((r) => !r.cancelled)
    if (filter === 'x') return receipts.filter((r) => r.cancelled)
    return receipts
  }, [filter, receipts])

  const shownRows = filtered.slice(0, limit)

  return (
    <>
      <PageHeader
        title="Phiếu thu"
        subtitle={`${validReceipts.length} phiếu hợp lệ trong kỳ 11/2026`}
        actions={[
          {
            label: 'Xuất danh sách',
            onClick: () => flash('Đã tạo tệp phieu-thu-11-2026.xlsx'),
          },
        ]}
      />

      <KpiStrip
        items={[
          {
            label: 'Phiếu hợp lệ',
            value: String(validReceipts.length),
            sub: `${receipts.length - validReceipts.length} phiếu đã hủy`,
            icon: Wallet,
            tone: 'primary',
          },
          {
            label: 'Tổng đã thu',
            value: formatShortTrieu(validTotal),
            sub: 'kỳ 11/2026',
            icon: CircleCheck,
            tone: 'success',
            subTone: 'success',
          },
          {
            label: 'Tiền mặt',
            value: formatShortTrieu(cashTotal),
            sub: `${cashReceipts.length} phiếu`,
            icon: Clock,
            tone: 'warning',
          },
          {
            label: 'Chuyển khoản',
            value: formatShortTrieu(validTotal - cashTotal),
            sub: `${validReceipts.length - cashReceipts.length} phiếu`,
            icon: TriangleAlert,
            tone: 'danger',
          },
        ]}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex flex-wrap items-center gap-x-[16px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px]">
          <SegmentedControl
            ariaLabel="Lọc"
            value={filter}
            onChange={(next) => {
              setFilter(next)
              setLimit(25)
            }}
            options={[
              { value: 'all', label: 'Tất cả', count: receipts.length },
              { value: 'ok', label: 'Hợp lệ', count: validReceipts.length },
              { value: 'x', label: 'Đã hủy', count: receipts.length - validReceipts.length },
            ]}
          />
        </div>

        <div className="overflow-x-auto">
          <div role="table" aria-label="Phiếu thu" className="min-w-[860px]">
            <div
              role="row"
              className="grid h-[36px] grid-cols-[150px_140px_minmax(0,1fr)_120px_140px_100px] items-center gap-[12px] border-b border-[var(--line-divider)] bg-[var(--bg-table-header)] px-[16px] text-[12px] font-semibold text-[var(--text-secondary-strong)]"
            >
              <span>Số phiếu</span>
              <span>Ngày thu</span>
              <span>Căn · người nộp</span>
              <span>Hình thức</span>
              <span className="text-right">Số tiền</span>
              <span>Trạng thái</span>
            </div>

            {shownRows.map((r) => (
              <button
                key={r.receiptNumber}
                type="button"
                role="row"
                onClick={() => openReceiptDrawer(r.receiptNumber)}
                className="grid h-[44px] w-full grid-cols-[150px_140px_minmax(0,1fr)_120px_140px_100px] items-center gap-[12px] border-0 border-b border-[var(--line-row)] bg-[var(--bg-surface)] px-[16px] text-left text-[14px] transition-[background-color] duration-150 hover:bg-[var(--bg-surface-subtle)]"
              >
                <b className="font-mono-code text-[12px] font-semibold text-[var(--text-primary)]">
                  {r.receiptNumber}
                </b>
                <span className="text-[13px] text-[var(--text-secondary-strong)]">
                  {r.paidAtDisplay}
                </span>
                <span className="truncate text-[var(--text-primary)]">
                  <b className="font-mono-code text-[13px] font-semibold">{r.apartmentCode}</b> ·{' '}
                  {r.payerName}
                </span>
                <span className="text-[13px] text-[var(--text-secondary-strong)]">{r.method}</span>
                <span
                  className={cn(
                    'text-right font-semibold tabular-nums',
                    r.cancelled
                      ? 'text-[var(--text-muted)] line-through'
                      : 'text-[var(--text-primary)]',
                  )}
                >
                  {formatMoney(r.totalAmount)}
                </span>
                <span>
                  <StatusBadge tone={r.cancelled ? 'neutral' : 'success'}>
                    {r.cancelled ? 'Đã hủy' : 'Hợp lệ'}
                  </StatusBadge>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[var(--line-divider)] px-[16px] py-[8px] text-[12px] text-[var(--text-secondary)]">
          <span>
            Hiển thị {shownRows.length} / {filtered.length} phiếu
          </span>
          {filtered.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((prev) => prev + 25)}
              className="h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
            >
              Tải thêm
            </button>
          )}
        </div>
      </section>
    </>
  )
}
