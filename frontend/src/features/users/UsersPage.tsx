import React from 'react'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { ROLE_LABELS } from '../bluemoon/seed'
import { PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'

export const UsersPage: React.FC = () => {
  const { accounts, auditLogs, toggleAccount, resetAccountPassword, openAccountDrawer, liveMode, liveStatus } =
    useBlueMoon()

  return (
    <>
      <PageHeader
        title="Tài khoản"
        subtitle="Thành viên Ban quản trị và quyền theo vai trò"
        actions={[
          {
            label: 'Thêm tài khoản',
            primary: true,
            onClick: openAccountDrawer,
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
                  Thành viên
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Vai trò
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Đăng nhập gần nhất
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Trạng thái
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Cho đăng nhập
                </th>
                <th scope="col">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((a) => {
                const statusTone =
                  a.effectiveStatus === 'A'
                    ? 'success'
                    : a.effectiveStatus === 'I'
                      ? 'neutral'
                      : 'warning'
                return (
                  <tr key={a.username}>
                    <td className="border-t border-[var(--line-row)] px-[16px] py-[10px]">
                      <b className="text-[14px] font-semibold text-[var(--text-primary)]">
                        {a.fullName}
                      </b>
                      <br />
                      <span className="font-mono-code text-[12px] text-[var(--text-secondary)]">
                        {a.username}
                      </span>
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]">
                      {ROLE_LABELS[a.role]}
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-[13px] text-[var(--text-secondary-strong)]">
                      {a.lastLogin}
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px]">
                      <StatusBadge tone={statusTone}>{a.statusLabel}</StatusBadge>
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px]">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={a.enabled}
                        aria-label={`Cho phép ${a.fullName} đăng nhập`}
                        onClick={() => toggleAccount(a.username)}
                        className="h-[24px] w-[40px] rounded-[6px] border-0 p-[3px] transition-colors duration-150"
                        style={{
                          backgroundColor: a.enabled ? '#1A4EBA' : 'var(--switch-off-bg)',
                        }}
                      >
                        <span
                          className="block h-[18px] w-[18px] rounded-full shadow-[0_1px_2px_rgba(0,0,0,.2)] transition-transform duration-150"
                          style={{
                            backgroundColor: 'var(--switch-knob-bg)',
                            transform: a.enabled ? 'translateX(16px)' : 'translateX(0)',
                          }}
                        />
                      </button>
                    </td>
                    <td className="border-t border-[var(--line-row)] px-[16px] text-right">
                      <button
                        type="button"
                        onClick={() => resetAccountPassword(a.username)}
                        className="h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
                      >
                        Cấp mật khẩu tạm
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        {liveMode && (
          <SectionNotice
            state={liveStatus.accounts}
            forbiddenText="Chỉ Quản trị viên xem được danh sách tài khoản."
            empty={accounts.length === 0}
          />
        )}
      </section>

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="flex h-[48px] items-center border-b border-[var(--line-divider)] px-[18px]">
          <h2 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
            Nhật ký thao tác
          </h2>
        </div>

        <ol className="m-0 list-none p-0">
          {auditLogs.map((l) => (
            <li
              key={l.id}
              className="grid min-h-[42px] grid-cols-[110px_110px_minmax(0,1fr)] items-center gap-[12px] border-b border-[var(--line-row)] px-[18px] py-[6px] text-[14px]"
            >
              <span className="text-[13px] text-[var(--text-secondary)]">{l.time}</span>
              <span className="font-mono-code text-[12px] text-[var(--text-secondary-strong)]">
                {l.username}
              </span>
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
