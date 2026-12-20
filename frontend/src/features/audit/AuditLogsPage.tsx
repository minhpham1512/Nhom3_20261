import React, { useDeferredValue, useState } from 'react'
import type { AuditAction, AuditLogListResponse } from '@shared'
import { api } from '../../lib/client'
import { cn } from '../../lib/cn'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { useLoadable } from '../households/householdsApi'
import { PageHeader, SearchInput, SectionNotice } from '../../components/BlueMoonUI'
import { Pager } from '../../components/ListUI'
import { INPUT_CLASS } from '../../components/formStyles'
import { ACTION_LABEL, describeAuditLog, ENTITY_LABEL } from './auditText'

const PAGE_SIZE = 50
const FILTER_CLASS = cn(INPUT_CLASS, 'h-[34px]')

const LogRow: React.FC<{ time: string; username: string; description: string }> = ({ time, username, description }) => (
  <li className="grid min-h-[42px] grid-cols-[130px_110px_minmax(0,1fr)] items-center gap-[12px] border-b border-[var(--line-row)] px-[18px] py-[6px] text-[14px]">
    <span className="text-[13px] tabular-nums text-[var(--text-secondary)]">{time}</span>
    <span className="font-mono-code truncate text-[12px] text-[var(--text-secondary-strong)]" title={username}>
      {username}
    </span>
    <span className="break-words text-[var(--text-primary)]">{description}</span>
  </li>
)

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/** Ngày chọn trên lịch là ngày theo giờ máy người xem: lấy từ 00:00 đến hết ngày. */
const dayStart = (date: string) => new Date(`${date}T00:00:00`).toISOString()
const dayEnd = (date: string) => new Date(`${date}T23:59:59.999`).toISOString()

/** Nhật ký thao tác: chỉ Trưởng BQT xem được (khớp GET /api/audit-logs ở backend). */
export const AuditLogsPage: React.FC = () => {
  const { auditLogs, liveMode } = useBlueMoon()
  const [username, setUsername] = useState('')
  const deferredUsername = useDeferredValue(username)
  const [entityType, setEntityType] = useState('')
  const [action, setAction] = useState<AuditAction | ''>('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)

  const params = {
    username: deferredUsername.trim() || undefined,
    entityType: entityType || undefined,
    action: action || undefined,
    from: from ? dayStart(from) : undefined,
    to: to ? dayEnd(to) : undefined,
    page,
    pageSize: PAGE_SIZE,
  }
  const list = useLoadable(liveMode ? `audit-${JSON.stringify(params)}` : null, () =>
    api.get<AuditLogListResponse>('/audit-logs', { params }).then((r) => r.data),
  )
  const filtered = Boolean(username.trim() || entityType || action || from || to)

  // Đổi bộ lọc thì về trang đầu.
  const filter = (apply: () => void) => {
    apply()
    setPage(1)
  }
  const clearFilters = () =>
    filter(() => {
      setUsername('')
      setEntityType('')
      setAction('')
      setFrom('')
      setTo('')
    })

  return (
    <>
      <PageHeader
        title="Nhật ký"
        subtitle={`Ai đã làm gì, lúc nào${list.data ? ` · ${list.data.total.toLocaleString('vi-VN')} thao tác` : ''}`}
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        {liveMode && (
          <div className="flex flex-wrap items-center gap-x-[12px] gap-y-[10px] border-b border-[var(--line-divider)] px-[14px] py-[10px] text-[13px] text-[var(--text-secondary-strong)]">
            <SearchInput
              ariaLabel="Tìm người thao tác"
              value={username}
              onChange={(v) => filter(() => setUsername(v))}
              placeholder="Tên đăng nhập…"
              className="sm:w-[180px]"
            />
            <select
              aria-label="Lọc đối tượng"
              value={entityType}
              onChange={(e) => filter(() => setEntityType(e.target.value))}
              className={FILTER_CLASS}
            >
              <option value="">Mọi đối tượng</option>
              {Object.entries(ENTITY_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Lọc hành động"
              value={action}
              onChange={(e) => filter(() => setAction(e.target.value as AuditAction | ''))}
              className={FILTER_CLASS}
            >
              <option value="">Mọi hành động</option>
              {Object.entries(ACTION_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-[6px]">
              Từ
              <input
                type="date"
                value={from}
                max={to || undefined}
                onChange={(e) => filter(() => setFrom(e.target.value))}
                className={FILTER_CLASS}
              />
            </label>
            <label className="flex items-center gap-[6px]">
              Đến
              <input
                type="date"
                value={to}
                min={from || undefined}
                onChange={(e) => filter(() => setTo(e.target.value))}
                className={FILTER_CLASS}
              />
            </label>
            {filtered && (
              <button
                type="button"
                onClick={clearFilters}
                className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
              >
                Bỏ lọc
              </button>
            )}
          </div>
        )}

        <ol className="m-0 list-none p-0" aria-busy={list.loading}>
          {liveMode
            ? list.data?.items.map((l) => (
                <LogRow
                  key={l.id}
                  time={formatTime(l.createdAt)}
                  username={l.username || 'Hệ thống'}
                  description={describeAuditLog(l)}
                />
              ))
            : auditLogs.map((l) => (
                <LogRow key={l.id} time={l.time} username={l.username} description={l.description} />
              ))}
        </ol>
        {liveMode && (
          <>
            <SectionNotice
              state={{ loading: list.loading && !list.data, error: list.error, forbidden: false }}
              empty={list.data?.items.length === 0}
              emptyText={filtered ? 'Không có thao tác nào khớp bộ lọc.' : 'Chưa có thao tác nào được ghi lại.'}
            />
            <Pager page={page} pageSize={PAGE_SIZE} total={list.data?.total ?? 0} onChange={setPage} />
          </>
        )}
      </section>
    </>
  )
}
