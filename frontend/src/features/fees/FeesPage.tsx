import React from 'react'
import { useAuth } from '../auth/useAuth'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { formatMoney } from '../bluemoon/format'
import { UNIT_LABEL } from './feeMethods'
import { PageHeader, SectionNotice, StatusBadge } from '../../components/BlueMoonUI'

export const FeesPage: React.FC = () => {
  const { fees, openFeeDrawer, liveMode, liveStatus } = useBlueMoon()
  const { user } = useAuth()
  // Chỉ Kế toán được thêm/sửa khoản thu (khớp requireRoles ở backend); chế độ demo giữ nguyên.
  const canWrite = !liveMode || user?.role === 'KE_TOAN'

  return (
    <>
      <PageHeader
        title="Khoản thu"
        subtitle="Khoản bắt buộc tính theo diện tích, theo số xe hoặc nhập tay từng hộ"
        actions={
          canWrite
            ? [
                {
                  label: 'Thêm khoản thu',
                  primary: true,
                  onClick: () => openFeeDrawer(null, '', null),
                },
              ]
            : []
        }
      />

      <section className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse">
            <thead>
              <tr className="bg-[var(--bg-table-header)]">
                <th
                  scope="col"
                  className="h-[36px] px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Khoản thu
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-left text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Loại
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Đơn giá
                </th>
                <th
                  scope="col"
                  className="px-[16px] text-right text-[12px] font-semibold text-[var(--text-secondary-strong)]"
                >
                  Dự kiến mỗi kỳ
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
              {fees.map((f) => {
                const method = f.calculationMethod ?? 'THEO_DIEN_TICH'
                return (
                <tr key={f.key}>
                  <td className="border-t border-[var(--line-row)] px-[16px] py-[12px]">
                    <b className="text-[14px] font-semibold text-[var(--text-primary)]">{f.name}</b>
                    <br />
                    <span className="text-[12px] text-[var(--text-secondary)]">{f.description}</span>
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-[14px] text-[var(--text-primary)]">
                    {f.isVoluntary ? 'Tự nguyện' : 'Bắt buộc'}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right whitespace-nowrap">
                    <b className="text-[14px] font-semibold text-[var(--text-primary)] tabular-nums">
                      {method === 'NHAP_TAY'
                        ? 'Theo từng hộ'
                        : f.unitPrice > 0
                          ? `${f.unitPrice.toLocaleString('vi-VN')} ${UNIT_LABEL[method]}`
                          : 'Tùy tâm'}
                    </b>
                    {f.nextPrice !== undefined && (
                      <>
                        <br />
                        <span className="text-[12px] text-[var(--primary-text)] tabular-nums">
                          Từ {f.nextPriceFrom ?? '12/2026'}: {f.nextPrice.toLocaleString('vi-VN')} {UNIT_LABEL[method]}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right text-[14px] whitespace-nowrap text-[var(--text-primary)] tabular-nums">
                    {f.expectedPerPeriod ? formatMoney(f.expectedPerPeriod) : '—'}
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px]">
                    <StatusBadge tone={f.statusTone}>{f.displayStatus}</StatusBadge>
                  </td>
                  <td className="border-t border-[var(--line-row)] px-[16px] text-right">
                    {canWrite && method !== 'NHAP_TAY' && (
                    <button
                      type="button"
                      aria-label={`Sửa ${f.name}`}
                      onClick={() =>
                        openFeeDrawer(
                          f.key,
                          f.name,
                          f.nextPrice ?? (f.unitPrice > 0 ? f.unitPrice : null),
                        )
                      }
                      className="h-[30px] rounded-[8px] border border-[var(--line-input)] bg-[var(--bg-surface)] px-[12px] text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-button-hover)]"
                    >
                      Sửa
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
            state={liveStatus.fees}
            forbiddenText="Vai trò của bạn không được xem danh sách khoản thu."
            empty={fees.length === 0}
            emptyText="Chưa có khoản thu nào."
          />
        )}
      </section>
    </>
  )
}
