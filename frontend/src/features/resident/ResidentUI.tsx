import React, { type ReactNode } from 'react'
import type { Due } from '@shared'
import { StatusBadge } from '../../components/BlueMoonUI'
import { formatMoney } from '../bluemoon/format'
import { isoToDisplay } from '../bluemoon/liveData'
import { DUE_STATUS_META, monthLabel } from '../receipts/receiptsApi'

export const ResidentSection: React.FC<{ title: string; children: ReactNode; className?: string }> = ({
  title,
  children,
  className = '',
}) => (
  <section className={`overflow-hidden rounded-[10px] bg-[var(--bg-surface)] ${className}`}>
    <h2 className="m-0 flex h-[56px] items-center px-[20px] text-[16px] font-semibold text-[var(--text-primary)]">
      {title}
    </h2>
    {children}
  </section>
)

export const ROW_CLASS =
  'flex min-h-[58px] items-center justify-between gap-[12px] border-t border-[var(--line-divider)] px-[20px] py-[10px] text-[14px] text-[var(--text-primary)]'

export const DueRow: React.FC<{ due: Due }> = ({ due }) => {
  const status = DUE_STATUS_META[due.status]
  return (
    <div className={ROW_CLASS}>
      <span className="flex min-w-0 flex-col">
        <span>{due.feeName}</span>
        <span className="text-[12px] text-[var(--text-secondary)]">
          Kỳ {monthLabel(due.month)}
          {due.quantity ? ` · ${due.quantity} xe` : ''}
          {due.dueDate ? ` · hạn ${isoToDisplay(due.dueDate)}` : ''}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-[12px]">
        <span className="flex flex-col items-end">
          <b className="font-semibold tabular-nums">{formatMoney(due.amountDue)}</b>
          {due.status === 'NOP_THIEU' && (
            <span className="text-[12px] text-[var(--warning-text)] tabular-nums">
              còn {formatMoney(due.amountRemaining)}
            </span>
          )}
        </span>
        <StatusBadge pill tone={status.tone}>
          {status.label}
        </StatusBadge>
      </span>
    </div>
  )
}
