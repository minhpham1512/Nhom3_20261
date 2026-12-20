import React from 'react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { PageHeader, SectionNotice } from '../../components/BlueMoonUI'

/** Nhật ký thao tác: chỉ Trưởng BQT xem được (khớp GET /api/audit-logs ở backend). */
export const AuditLogsPage: React.FC = () => {
  const { auditLogs, liveMode, liveStatus } = useBlueMoon()

  return (
    <>
      <PageHeader title="Nhật ký" subtitle="Ai đã làm gì, lúc nào · 50 thao tác gần nhất" />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex h-[48px] items-center border-b border-[var(--line-divider)] px-[18px]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">Nhật ký thao tác</h2>
        </div>

        <ol className="m-0 list-none p-0">
          {auditLogs.map((l) => (
            <li
              key={l.id}
              className="grid min-h-[42px] grid-cols-[110px_110px_minmax(0,1fr)] items-center gap-[12px] border-b border-[var(--line-row)] px-[18px] py-[6px] text-[14px]"
            >
              <span className="text-[13px] text-[var(--text-secondary)]">{l.time}</span>
              <span className="font-mono-code text-[12px] text-[var(--text-secondary-strong)]">{l.username}</span>
              <span className="text-[var(--text-primary)]">{l.description}</span>
            </li>
          ))}
        </ol>
        {liveMode && (
          <SectionNotice
            state={liveStatus.auditLogs}
            forbiddenText="Chỉ Trưởng BQT xem được nhật ký thao tác."
            empty={auditLogs.length === 0}
            emptyText="Chưa có thao tác nào được ghi lại."
          />
        )}
      </section>
    </>
  )
}
