import React, { useState } from 'react'
import { Download, FileSpreadsheet } from 'lucide-react'
import type { ImportResult } from '@shared'
import { DrawerFooter, DrawerShell } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { householdsApi } from './householdsApi'

const TEMPLATE_URL = '/templates/mau-nhap-ho-nhan-khau.xlsx'
const MAX_BYTES = 5 * 1024 * 1024

/** Bước hiện tại: chưa kiểm tra, đã kiểm tra (dryRun), đã nhập. */
type Phase = 'pick' | 'checked' | 'imported'

const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** US13: nhập hộ và nhân khẩu từ file Excel. Kiểm tra trước (dryRun), xem lỗi theo dòng, rồi mới nhập. */
export const ImportHouseholdsDrawer: React.FC<{
  onClose: () => void
  onImported: (result: ImportResult) => void
}> = ({ onClose, onImported }) => {
  const [file, setFile] = useState<File | null>(null)
  const [phase, setPhase] = useState<Phase>('pick')
  const [result, setResult] = useState<ImportResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fileProblem = !file
    ? null
    : !file.name.toLowerCase().endsWith('.xlsx')
      ? 'Chỉ nhận file Excel .xlsx.'
      : file.size > MAX_BYTES
        ? 'File tối đa 5 MB.'
        : null

  const pickFile = (f: File | null) => {
    setFile(f)
    setPhase('pick')
    setResult(null)
    setError(null)
  }

  const run = async (dryRun: boolean) => {
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      const r = await householdsApi.importExcel(file, dryRun)
      setResult(r)
      setPhase(dryRun ? 'checked' : 'imported')
      if (!dryRun) onImported(r)
    } catch (err) {
      setError(apiErrorMessage(err, dryRun ? 'Không kiểm tra được file.' : 'Không nhập được file.'))
    } finally {
      setBusy(false)
    }
  }

  const footer =
    phase === 'imported'
      ? { label: 'Xong', onClick: onClose, disabled: false }
      : phase === 'checked' && result
        ? {
            label: busy
              ? 'Đang nhập…'
              : result.successRows > 0
                ? `Nhập ${result.successRows} dòng hợp lệ`
                : 'Không có dòng hợp lệ để nhập',
            onClick: () => void run(false),
            disabled: busy || result.successRows === 0,
          }
        : {
            label: busy ? 'Đang kiểm tra…' : 'Kiểm tra file',
            onClick: () => void run(true),
            disabled: busy || !file || !!fileProblem,
          }

  return (
    <DrawerShell kicker="Hộ khẩu" title="Nhập từ Excel" onClose={onClose}>
      <div className="flex-1 space-y-[18px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <section className="space-y-[8px]">
          <p className="m-0 text-[13px] font-semibold text-[var(--text-primary)]">1. Điền dữ liệu theo file mẫu</p>
          <a
            href={TEMPLATE_URL}
            download
            className="inline-flex h-[34px] items-center gap-[7px] rounded-[10px] border border-[var(--line-input)] px-[12px] text-[13px] font-semibold text-[var(--text-primary)] no-underline hover:bg-[var(--bg-surface-button-hover)] hover:no-underline"
          >
            <Download className="h-[15px] w-[15px]" />
            Tải file mẫu
          </a>
          <ul className={cn(HINT_CLASS, 'm-0 space-y-[3px] pl-[18px]')}>
            <li>Mỗi dòng là một nhân khẩu; chỉ trang tính đầu tiên được đọc.</li>
            <li>Căn chưa có hộ: cần một dòng “Chủ hộ” kèm diện tích và ngày chuyển đến.</li>
            <li>Căn đã có hộ đang ở: các dòng khác được thêm vào hộ đó.</li>
            <li>Dòng lỗi hoặc trùng CCCD bị bỏ qua và báo lại theo số dòng.</li>
          </ul>
        </section>

        <section className="space-y-[8px]">
          <label className={LABEL_CLASS}>
            2. Chọn file .xlsx
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="text-[13px] font-normal text-[var(--text-secondary)] file:mr-[10px] file:h-[34px] file:cursor-pointer file:rounded-[10px] file:border file:border-solid file:border-[var(--line-input)] file:bg-[var(--bg-surface)] file:px-[12px] file:text-[13px] file:font-semibold file:text-[var(--text-primary)]"
            />
          </label>
          {file && (
            <p className={cn(HINT_CLASS, 'm-0 flex items-center gap-[6px]')}>
              <FileSpreadsheet className="h-[14px] w-[14px] shrink-0" />
              <span className="truncate">{file.name}</span>
              <span className="shrink-0">· {formatSize(file.size)}</span>
            </p>
          )}
          {fileProblem && <p className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>{fileProblem}</p>}
        </section>

        {result && <ImportSummary result={result} phase={phase} />}

        {error && (
          <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>
            {error}
          </p>
        )}
      </div>
      <DrawerFooter onCancel={onClose} primaryLabel={footer.label} onPrimary={footer.onClick} disabled={footer.disabled} />
    </DrawerShell>
  )
}

const ImportSummary: React.FC<{ result: ImportResult; phase: Phase }> = ({ result, phase }) => (
  <section aria-live="polite" className="space-y-[10px] border-t border-[var(--line-divider)] pt-[14px]">
    <p className="m-0 text-[13px] font-semibold text-[var(--text-primary)]">
      {phase === 'imported' ? 'Kết quả nhập' : 'Kết quả kiểm tra'}
    </p>
    <div className="grid grid-cols-3 gap-[8px]">
      {[
        { label: 'Tổng số dòng', value: result.totalRows, tone: 'text-[var(--text-primary)]' },
        {
          label: phase === 'imported' ? 'Đã nhập' : 'Hợp lệ',
          value: result.successRows,
          tone: 'text-[var(--success-text)]',
        },
        { label: 'Lỗi', value: result.errorRows, tone: result.errorRows ? 'text-[var(--danger-text)]' : 'text-[var(--text-primary)]' },
      ].map((s) => (
        <div key={s.label} className="rounded-[10px] bg-[var(--bg-surface-subtle)] px-[12px] py-[10px]">
          <div className="text-[12px] text-[var(--text-secondary)]">{s.label}</div>
          <div className={cn('text-[20px] font-bold tabular-nums', s.tone)}>{s.value}</div>
        </div>
      ))}
    </div>

    {result.errors.length > 0 && (
      <div className="max-h-[320px] overflow-y-auto rounded-[10px] border border-[var(--line-divider)]">
        <table className="w-full border-collapse text-[13px]">
          <caption className="sr-only">Các dòng bị bỏ qua</caption>
          <thead className="sticky top-0 bg-[var(--bg-table-header)]">
            <tr>
              <th scope="col" className="h-[32px] w-[56px] px-[10px] text-left font-semibold text-[var(--text-secondary-strong)]">
                Dòng
              </th>
              <th scope="col" className="px-[10px] text-left font-semibold text-[var(--text-secondary-strong)]">
                Lý do
              </th>
            </tr>
          </thead>
          <tbody>
            {result.errors.map((e, i) => (
              <tr key={`${e.rowNumber}-${i}`} className="border-t border-[var(--line-row)] align-top">
                <td className="px-[10px] py-[7px] font-semibold text-[var(--text-primary)] tabular-nums">{e.rowNumber}</td>
                <td className="px-[10px] py-[7px] text-[var(--text-primary)]">
                  {e.field && <span className="text-[var(--text-secondary)]">{e.field}: </span>}
                  {e.reason}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}

    {phase === 'checked' && result.successRows > 0 && (
      <p className={cn(HINT_CLASS, 'm-0')}>Chưa ghi dữ liệu. Bấm nút bên dưới để nhập các dòng hợp lệ; dòng lỗi sẽ bị bỏ qua.</p>
    )}
  </section>
)
