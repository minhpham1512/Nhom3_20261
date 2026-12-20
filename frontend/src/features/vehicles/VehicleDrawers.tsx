import React, { useDeferredValue, useState } from 'react'
import type { Vehicle, VehicleType } from '@shared'
import { DrawerFooter, DrawerShell, SearchInput } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { apiErrorMessage } from '../../lib/errors'
import { cn } from '../../lib/cn'
import { isoToDisplay, todayIso } from '../bluemoon/liveData'
import { useHouseholdList } from '../households/householdsApi'
import { VEHICLE_LABEL, VEHICLE_TYPES, vehiclesApi } from './vehiclesApi'

const BODY_CLASS = 'flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]'

export const RegisterVehicleDrawer: React.FC<{ onClose: () => void; onSaved: (v: Vehicle) => void }> = ({
  onClose,
  onSaved,
}) => {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const households = useHouseholdList({ q: deferredQuery, status: 'DANG_O', page: 1 })
  const [household, setHousehold] = useState<{ id: number; apartmentCode: string } | null>(null)
  const [plate, setPlate] = useState('')
  const [type, setType] = useState<VehicleType>('XE_MAY')
  const [registeredAt, setRegisteredAt] = useState(todayIso)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Cùng luật với backend: sau khi bỏ dấu cách, chấm, gạch còn 4–20 chữ hoặc số.
  const plateLength = plate.replace(/[^A-Za-z0-9]/g, '').length
  const plateOk = plateLength >= 4 && plateLength <= 20

  const save = async () => {
    if (!household) return
    setSaving(true)
    setError(null)
    try {
      onSaved(
        await vehiclesApi.register({
          householdId: household.id,
          plateNumber: plate,
          vehicleType: type,
          registeredAt,
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      )
    } catch (err) {
      setError(apiErrorMessage(err, 'Không đăng ký được xe.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <DrawerShell kicker="Gửi xe" title="Đăng ký xe" onClose={onClose}>
      <div className={BODY_CLASS}>
        {household ? (
          <div className="flex items-center justify-between rounded-[10px] border border-[var(--line-divider)] px-[12px] py-[10px] text-[14px] text-[var(--text-primary)]">
            <span>
              Hộ căn <b className="font-mono-code">{household.apartmentCode}</b>
            </span>
            <button
              type="button"
              onClick={() => setHousehold(null)}
              className="border-0 bg-transparent p-0 text-[13px] font-semibold text-[var(--primary-text)] hover:underline"
            >
              Đổi hộ
            </button>
          </div>
        ) : (
          <div className="space-y-[8px]">
            <SearchInput
              ariaLabel="Tìm hộ"
              value={query}
              onChange={setQuery}
              placeholder="Mã căn, mã hộ khẩu, tên…"
              className="sm:w-full"
            />
            <ul className="m-0 max-h-[220px] list-none divide-y divide-[var(--line-row)] overflow-y-auto p-0">
              {(households.data?.items ?? []).map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    onClick={() => setHousehold({ id: h.id, apartmentCode: h.apartmentCode })}
                    className="w-full border-0 bg-transparent px-[4px] py-[9px] text-left text-[14px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]"
                  >
                    <b className="font-mono-code text-[13px]">{h.apartmentCode}</b> · {h.headOfHouseholdName || '—'}
                  </button>
                </li>
              ))}
            </ul>
            {households.error && (
              <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0')}>
                {households.error}
              </p>
            )}
          </div>
        )}

        <label className={LABEL_CLASS}>
          Biển số
          <input
            type="text"
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            placeholder="ví dụ: 29A-123.45"
            className={INPUT_CLASS}
          />
          <span className={plate && !plateOk ? ERROR_HINT_CLASS : HINT_CLASS}>
            Từ 4 đến 20 chữ hoặc số. Xe đạp không có biển thì nhập mã thẻ xe.
          </span>
        </label>
        <label className={LABEL_CLASS}>
          Loại xe
          <select value={type} onChange={(e) => setType(e.target.value as VehicleType)} className={INPUT_CLASS}>
            {VEHICLE_TYPES.map((t) => (
              <option key={t} value={t}>
                {VEHICLE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL_CLASS}>
          Gửi từ ngày
          <input
            type="date"
            value={registeredAt}
            onChange={(e) => setRegisteredAt(e.target.value)}
            className={INPUT_CLASS}
          />
          <span className={HINT_CLASS}>Gửi ngày nào trong tháng cũng tính đủ phí tháng đó.</span>
        </label>
        <label className={LABEL_CLASS}>
          Ghi chú
          <input
            type="text"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            className={INPUT_CLASS}
          />
        </label>
        {error && (
          <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>
            {error}
          </p>
        )}
      </div>
      <DrawerFooter
        onCancel={onClose}
        primaryLabel={saving ? 'Đang lưu…' : 'Đăng ký'}
        onPrimary={() => void save()}
        disabled={!household || !plateOk || !registeredAt || saving}
      />
    </DrawerShell>
  )
}

export const CancelVehicleDrawer: React.FC<{
  vehicle: Vehicle
  onClose: () => void
  onSaved: (v: Vehicle) => void
}> = ({ vehicle, onClose, onSaved }) => {
  const today = todayIso()
  // Xe đăng ký trước cho ngày sau: ngày hủy không được sớm hơn ngày đăng ký.
  const [date, setDate] = useState(vehicle.registeredAt > today ? vehicle.registeredAt : today)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    setSaving(true)
    setError(null)
    try {
      onSaved(await vehiclesApi.cancel(vehicle.id, date))
    } catch (err) {
      setError(apiErrorMessage(err, 'Không hủy được.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <DrawerShell kicker="Hủy gửi xe" title={vehicle.plateNumber} onClose={onClose}>
      <div className={BODY_CLASS}>
        <p className="m-0 text-[14px] text-[var(--text-primary)]">
          {VEHICLE_LABEL[vehicle.vehicleType]} của căn <b>{vehicle.apartmentCode}</b>, gửi từ{' '}
          {isoToDisplay(vehicle.registeredAt)}.
        </p>
        <label className={LABEL_CLASS}>
          Ngày hủy
          <input
            type="date"
            value={date}
            min={vehicle.registeredAt}
            onChange={(e) => setDate(e.target.value)}
            className={INPUT_CLASS}
          />
          <span className={HINT_CLASS}>Tháng có ngày hủy vẫn tính đủ phí. Muốn gửi lại thì đăng ký mới.</span>
        </label>
        {error && (
          <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>
            {error}
          </p>
        )}
      </div>
      <DrawerFooter
        danger
        onCancel={onClose}
        primaryLabel={saving ? 'Đang lưu…' : 'Xác nhận hủy gửi'}
        onPrimary={() => void save()}
        disabled={!date || saving}
      />
    </DrawerShell>
  )
}
