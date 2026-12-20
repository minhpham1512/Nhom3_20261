import React from 'react'
import { useNavigate } from 'react-router-dom'
import { ScrollText } from 'lucide-react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { SectionNotice } from '../../components/BlueMoonUI'
import { FinanceOverview } from './FinanceOverview'

const RECENT_LOG_COUNT = 6

/** Nhật ký gần đây: chỉ Trưởng BQT được xem (GET /api/audit-logs). */
const RecentAuditLogs: React.FC = () => {
  const navigate = useNavigate()
  const { auditLogs, liveMode, liveStatus } = useBlueMoon()
  const recent = auditLogs.slice(0, RECENT_LOG_COUNT)

  return (
    <div className="flex flex-col gap-[10px] border-t border-[var(--line-divider)] pt-[18px]">
      <div className="flex items-center justify-between gap-[8px]">
        <h2 className="m-0 flex items-center gap-[8px] text-[15px] font-semibold text-[var(--text-secondary-strong)]">
          <ScrollText className="h-[16px] w-[16px]" />
          Nhật ký gần đây
        </h2>
        <button
          type="button"
          onClick={() => navigate('/audit-logs')}
          className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
        >
          Xem tất cả
        </button>
      </div>

      <ol className="m-0 flex list-none flex-col p-0">
        {recent.map((l) => (
          <li key={l.id} className="flex flex-col gap-[2px] border-b border-[var(--line-row)] py-[8px] last:border-b-0">
            <span className="text-[13px] text-[var(--text-primary)]">{l.description}</span>
            <span className="text-[12px] text-[var(--text-secondary)]">
              <span className="font-mono-code">{l.username}</span> · {l.time}
            </span>
          </li>
        ))}
      </ol>
      {liveMode && (
        <SectionNotice
          state={liveStatus.auditLogs}
          forbiddenText="Chỉ Trưởng BQT xem được nhật ký thao tác."
          empty={recent.length === 0}
          emptyText="Chưa có thao tác nào được ghi lại."
        />
      )}
    </div>
  )
}

/** Tổng quan của Trưởng Ban quản trị: theo dõi tài chính (chỉ xem) và nhật ký thao tác. */
export const BoardDashboard: React.FC = () => <FinanceOverview view="bqt" asideExtra={<RecentAuditLogs />} />
