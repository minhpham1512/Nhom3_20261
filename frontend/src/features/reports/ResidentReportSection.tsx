import React, { useState } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { SegmentedControl } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { useBlueMoon } from '../bluemoon/useBlueMoon'
import { todayIso } from '../bluemoon/liveData'
import { downloadResidentReport, RESIDENT_REPORT_LABEL, type ResidentReportType } from './reportsApi'

const TYPES: ResidentReportType[] = ['HOUSEHOLDS', 'MEMBERS', 'RESIDENCE_RECORDS']

const HINT: Record<ResidentReportType, string> = {
  HOUSEHOLDS: 'Các hộ đang ở tại ngày chốt, kèm chủ hộ và số nhân khẩu theo tình trạng cư trú.',
  MEMBERS: 'Nhân khẩu có mặt tại ngày chốt: thường trú, tạm trú, tạm vắng.',
  RESIDENCE_RECORDS: 'Các bản ghi tạm trú, tạm vắng có hiệu lực trong khoảng thời gian.',
}

/** US12: xuất Excel danh sách hộ, nhân khẩu tại ngày chốt, hoặc tạm trú/tạm vắng trong một khoảng. */
export const ResidentReportSection: React.FC = () => {
  const { flash } = useBlueMoon()
  const today = todayIso()
  const [type, setType] = useState<ResidentReportType>('HOUSEHOLDS')
  const [asOf, setAsOf] = useState(today)
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`)
  const [to, setTo] = useState(today)
  const [exporting, setExporting] = useState(false)

  const isRange = type === 'RESIDENCE_RECORDS'
  const problem = isRange
    ? !from || !to
      ? 'Chọn đủ ngày bắt đầu và ngày kết thúc.'
      : from > to
        ? 'Ngày bắt đầu không được sau ngày kết thúc.'
        : null
    : !asOf
      ? 'Chọn ngày chốt dữ liệu.'
      : asOf > today
        ? 'Ngày chốt dữ liệu không được ở tương lai.'
        : null

  const handleExport = async () => {
    setExporting(true)
    try {
      await downloadResidentReport(
        type === 'RESIDENCE_RECORDS' ? { reportType: type, from, to } : { reportType: type, asOf },
      )
      flash(`Đã tải báo cáo ${RESIDENT_REPORT_LABEL[type].toLowerCase()}.`)
    } catch (err) {
      flash(apiErrorMessage(err, 'Không xuất được báo cáo. Vui lòng thử lại.'))
    } finally {
      setExporting(false)
    }
  }

  return (
    <section aria-labelledby="resident-report-title" className="overflow-hidden rounded-[10px] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-[var(--line-divider)] px-[18px] py-[8px]">
        <h2 id="resident-report-title" className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
          Báo cáo hộ & nhân khẩu
        </h2>
        <SegmentedControl
          ariaLabel="Loại báo cáo"
          value={type}
          onChange={setType}
          options={TYPES.map((t) => ({ value: t, label: RESIDENT_REPORT_LABEL[t] }))}
        />
      </div>

      <div className="flex flex-wrap items-end gap-[12px] px-[18px] pt-[14px] pb-[16px]">
        {isRange ? (
          <>
            <label className={LABEL_CLASS}>
              Từ ngày
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={INPUT_CLASS} />
            </label>
            <label className={LABEL_CLASS}>
              Đến ngày
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={INPUT_CLASS} />
            </label>
          </>
        ) : (
          <label className={LABEL_CLASS}>
            Ngày chốt dữ liệu
            <input type="date" value={asOf} max={today} onChange={(e) => setAsOf(e.target.value)} className={INPUT_CLASS} />
          </label>
        )}

        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting || !!problem}
          className="inline-flex h-[38px] items-center gap-[7px] rounded-[10px] border border-[var(--primary)] bg-[var(--primary)] px-[14px] text-[14px] font-semibold text-white transition-[background-color] duration-150 hover:bg-[var(--primary-hover)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <FileSpreadsheet className="h-[16px] w-[16px]" />
          {exporting ? 'Đang xuất…' : 'Xuất Excel'}
        </button>

        <p className={cn(problem ? ERROR_HINT_CLASS : HINT_CLASS, 'm-0 basis-full')}>{problem ?? HINT[type]}</p>
      </div>
    </section>
  )
}
