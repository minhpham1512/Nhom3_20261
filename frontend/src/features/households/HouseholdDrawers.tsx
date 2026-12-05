import React, { useState } from 'react'
import type { Household, HouseholdDetail, Member, MemberCreateRequest, MemberUpdateRequest } from '@shared'
import { DrawerFooter, DrawerShell } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { todayIso } from '../bluemoon/liveData'
import { ageOn, GENDERS, householdsApi } from './householdsApi'

type Gender = (typeof GENDERS)[number]

/* ---------- Kiểm tra giống backend (households.schema.ts / households.service.ts) ---------- */

const ID_RE = /^(\d{9}|\d{12})$/
const APT_RE = /^[A-Za-z0-9-]{1,20}$/

function parseArea(value: string): number | null {
  const n = Number(value.replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0 || n > 999999.99) return null
  // Sai số dấu phẩy động: 72.55 * 100 = 7254.999…
  return Math.abs(Math.round(n * 100) - n * 100) < 1e-6 ? n : null
}

/** Lỗi của phần thông tin người (dùng cho chủ hộ và nhân khẩu), null nếu hợp lệ. */
function personProblem(p: { fullName: string; dateOfBirth: string; identityNumber: string }): string | null {
  if (!p.fullName.trim()) return 'Nhập họ tên.'
  if (!p.dateOfBirth) return 'Chọn ngày sinh.'
  if (p.dateOfBirth > todayIso()) return 'Ngày sinh không được ở tương lai.'
  const id = p.identityNumber.trim()
  if (id && !ID_RE.test(id)) return 'Số CCCD/CMND gồm 9 hoặc 12 chữ số.'
  if (!id && ageOn(p.dateOfBirth) >= 14) return 'Từ 14 tuổi trở lên phải có số CCCD.'
  return null
}

/* ---------- Ô nhập dùng chung ---------- */

const PersonFields: React.FC<{
  value: { fullName: string; dateOfBirth: string; gender: Gender; identityNumber: string }
  onChange: (patch: Partial<{ fullName: string; dateOfBirth: string; gender: Gender; identityNumber: string }>) => void
}> = ({ value, onChange }) => {
  const needsId = value.dateOfBirth !== '' && ageOn(value.dateOfBirth) >= 14
  return (
    <>
      <label className={LABEL_CLASS}>
        Họ tên
        <input
          type="text"
          value={value.fullName}
          onChange={(e) => onChange({ fullName: e.target.value })}
          maxLength={100}
          className={INPUT_CLASS}
        />
      </label>
      <div className="grid grid-cols-2 gap-[12px]">
        <label className={LABEL_CLASS}>
          Ngày sinh
          <input
            type="date"
            value={value.dateOfBirth}
            max={todayIso()}
            onChange={(e) => onChange({ dateOfBirth: e.target.value })}
            className={INPUT_CLASS}
          />
        </label>
        <label className={LABEL_CLASS}>
          Giới tính
          <select value={value.gender} onChange={(e) => onChange({ gender: e.target.value as Gender })} className={INPUT_CLASS}>
            {GENDERS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className={LABEL_CLASS}>
        Số CCCD / CMND
        <input
          type="text"
          inputMode="numeric"
          value={value.identityNumber}
          onChange={(e) => onChange({ identityNumber: e.target.value.replace(/\D/g, '').slice(0, 12) })}
          className={cn(INPUT_CLASS, 'font-mono-code')}
        />
        <span className={HINT_CLASS}>{needsId ? 'Bắt buộc: người từ 14 tuổi trở lên.' : 'Trẻ dưới 14 tuổi có thể bỏ trống.'}</span>
      </label>
    </>
  )
}

const FormError: React.FC<{ message: string | null }> = ({ message }) =>
  message ? (
    <p role="alert" className={cn(ERROR_HINT_CLASS, 'm-0 text-[13px]')}>
      {message}
    </p>
  ) : null

/** Chạy lệnh lưu: khóa nút trong lúc gửi, lỗi backend hiện trong form. */
function useSubmit() {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (action: () => Promise<void>, fallback: string) => {
    setSaving(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(apiErrorMessage(err, fallback))
    } finally {
      setSaving(false)
    }
  }
  return { saving, error, setError, submit }
}

/* ---------- Thêm hộ ---------- */

export const CreateHouseholdDrawer: React.FC<{
  onClose: () => void
  onCreated: (h: HouseholdDetail) => void
}> = ({ onClose, onCreated }) => {
  const [apartmentCode, setApartmentCode] = useState('')
  const [area, setArea] = useState('')
  const [moveInDate, setMoveInDate] = useState(todayIso())
  const [head, setHead] = useState({ fullName: '', dateOfBirth: '', gender: 'Nam' as Gender, identityNumber: '' })
  const { saving, error, submit } = useSubmit()

  const areaM2 = parseArea(area)
  const problem = !APT_RE.test(apartmentCode.trim())
    ? 'Nhập mã căn (chữ, số, gạch ngang; tối đa 20 ký tự).'
    : areaM2 === null
      ? 'Diện tích phải lớn hơn 0, tối đa 2 chữ số thập phân.'
      : !moveInDate
        ? 'Chọn ngày chuyển đến.'
        : personProblem(head)
  // Chỉ hiện lỗi kiểm tra khi người dùng đã nhập gì đó, tránh báo đỏ ngay lúc mở form.
  const touched = apartmentCode !== '' || area !== '' || head.fullName !== ''

  const handleSave = () =>
    submit(async () => {
      const created = await householdsApi.create({
        apartmentCode: apartmentCode.trim().toUpperCase(),
        areaM2: areaM2!,
        moveInDate,
        headMember: {
          fullName: head.fullName.trim(),
          dateOfBirth: head.dateOfBirth,
          gender: head.gender,
          ...(head.identityNumber.trim() ? { identityNumber: head.identityNumber.trim() } : {}),
        },
      })
      onCreated(created)
    }, 'Không thêm được hộ.')

  return (
    <DrawerShell kicker="Hộ khẩu" title="Thêm hộ" onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <div className="grid grid-cols-2 gap-[12px]">
          <label className={LABEL_CLASS}>
            Mã căn
            <input
              type="text"
              value={apartmentCode}
              onChange={(e) => setApartmentCode(e.target.value.toUpperCase())}
              placeholder="ví dụ: 12A05"
              maxLength={20}
              className={cn(INPUT_CLASS, 'font-mono-code')}
            />
          </label>
          <label className={LABEL_CLASS}>
            Diện tích (m²)
            <input
              type="text"
              inputMode="decimal"
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="ví dụ: 72,5"
              className={INPUT_CLASS}
            />
          </label>
        </div>
        <label className={LABEL_CLASS}>
          Ngày chuyển đến
          <input type="date" value={moveInDate} onChange={(e) => setMoveInDate(e.target.value)} className={INPUT_CLASS} />
        </label>

        <fieldset className="m-0 space-y-[16px] border-0 border-t border-[var(--line-divider)] p-0 pt-[14px]">
          <legend className="float-left mb-[2px] text-[13px] font-semibold tracking-[0.05em] uppercase text-[var(--text-secondary)]">
            Chủ hộ
          </legend>
          <div className="clear-both" />
          <PersonFields value={head} onChange={(patch) => setHead((h) => ({ ...h, ...patch }))} />
        </fieldset>

        <FormError message={error ?? (touched ? problem : null)} />
      </div>
      <DrawerFooter onCancel={onClose} primaryLabel={saving ? 'Đang lưu…' : 'Thêm hộ'} onPrimary={handleSave} disabled={!!problem || saving} />
    </DrawerShell>
  )
}

/* ---------- Sửa hộ ---------- */

export const EditHouseholdDrawer: React.FC<{
  household: Household
  onClose: () => void
  onSaved: () => void
}> = ({ household, onClose, onSaved }) => {
  const [area, setArea] = useState(String(household.areaM2).replace('.', ','))
  const [moveInDate, setMoveInDate] = useState(household.moveInDate)
  const { saving, error, submit } = useSubmit()

  const areaM2 = parseArea(area)
  const changed = areaM2 !== household.areaM2 || moveInDate !== household.moveInDate
  const problem = areaM2 === null ? 'Diện tích phải lớn hơn 0, tối đa 2 chữ số thập phân.' : !moveInDate ? 'Chọn ngày chuyển đến.' : null

  const handleSave = () =>
    submit(async () => {
      await householdsApi.update(household.id, {
        ...(areaM2 !== household.areaM2 ? { areaM2: areaM2! } : {}),
        ...(moveInDate !== household.moveInDate ? { moveInDate } : {}),
      })
      onSaved()
    }, 'Không lưu được thay đổi.')

  return (
    <DrawerShell kicker="Sửa hộ" title={`Căn ${household.apartmentCode}`} onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className={LABEL_CLASS}>
          Diện tích (m²)
          <input type="text" inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} className={INPUT_CLASS} />
          <span className={HINT_CLASS}>Các kỳ phải nộp đã lập giữ nguyên số tiền; diện tích mới dùng cho kỳ lập sau.</span>
        </label>
        <label className={LABEL_CLASS}>
          Ngày chuyển đến
          <input type="date" value={moveInDate} onChange={(e) => setMoveInDate(e.target.value)} className={INPUT_CLASS} />
        </label>
        <FormError message={error ?? problem} />
      </div>
      <DrawerFooter
        onCancel={onClose}
        primaryLabel={saving ? 'Đang lưu…' : 'Lưu'}
        onPrimary={handleSave}
        disabled={!!problem || !changed || saving}
      />
    </DrawerShell>
  )
}

/* ---------- Ngừng quản lý hộ ---------- */

export const StopManagingDrawer: React.FC<{
  household: Household
  onClose: () => void
  onDone: () => void
}> = ({ household, onClose, onDone }) => {
  const [confirmed, setConfirmed] = useState(false)
  const { saving, error, submit } = useSubmit()

  return (
    <DrawerShell kicker="Ngừng quản lý" title={`Căn ${household.apartmentCode}`} onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px] text-[14px] leading-[21px] text-[var(--text-primary)]">
        <p className="m-0">
          Hộ <strong>{household.headOfHouseholdName}</strong> sẽ chuyển sang <strong>Đã chuyển đi</strong>. Nhân khẩu còn ở được ghi
          biến động chuyển đi. Lịch sử thu phí và hồ sơ vẫn được giữ lại; căn {household.apartmentCode} có thể nhận hộ mới.
        </p>
        <p className="m-0 text-[13px] text-[var(--text-secondary)]">Hộ còn khoản phí chưa nộp đủ thì không ngừng quản lý được.</p>
        <label className="flex items-start gap-[10px] text-[14px]">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-[3px]" />
          <span>Tôi xác nhận hộ đã chuyển đi khỏi chung cư.</span>
        </label>
        <FormError message={error} />
      </div>
      <DrawerFooter
        onCancel={onClose}
        danger
        primaryLabel={saving ? 'Đang lưu…' : 'Ngừng quản lý'}
        onPrimary={() =>
          submit(async () => {
            await householdsApi.remove(household.id)
            onDone()
          }, 'Không ngừng quản lý được hộ.')
        }
        disabled={!confirmed || saving}
      />
    </DrawerShell>
  )
}

/* ---------- Thêm / sửa nhân khẩu ---------- */

const RELATIONSHIPS = ['Vợ', 'Chồng', 'Con', 'Bố', 'Mẹ', 'Anh', 'Chị', 'Em', 'Cháu', 'Ông', 'Bà', 'Khác']

export const MemberDrawer: React.FC<{
  householdId: number
  apartmentCode: string
  /** Bỏ trống = thêm mới. */
  member?: Member
  onClose: () => void
  onSaved: (m: Member) => void
}> = ({ householdId, apartmentCode, member, onClose, onSaved }) => {
  const isHead = member?.isHouseholdHead ?? false
  const [person, setPerson] = useState({
    fullName: member?.fullName ?? '',
    dateOfBirth: member?.dateOfBirth ?? '',
    gender: (member?.gender ?? 'Nam') as Gender,
    identityNumber: member?.identityNumber ?? '',
  })
  const [relationship, setRelationship] = useState(member?.relationshipToHead ?? 'Con')
  const [eventType, setEventType] = useState<'' | 'SINH_MOI' | 'CHUYEN_DEN'>(member ? '' : 'CHUYEN_DEN')
  const [eventDate, setEventDate] = useState(todayIso())
  const [note, setNote] = useState('')
  const { saving, error, submit } = useSubmit()

  const relOk = isHead || (relationship.trim() !== '' && relationship.trim().toLowerCase() !== 'chủ hộ')
  const problem =
    personProblem(person) ??
    (!relOk
      ? 'Nhập quan hệ với chủ hộ (không dùng "Chủ hộ"; đổi chủ hộ làm bằng biến động).'
      : eventType && !eventDate
        ? 'Chọn ngày biến động.'
        : eventType && eventDate > todayIso()
          ? 'Ngày biến động không được ở tương lai.'
          : eventType && person.dateOfBirth && eventDate < person.dateOfBirth
            ? 'Ngày biến động không được trước ngày sinh.'
            : null)
  const touched = member !== undefined || person.fullName !== '' || person.dateOfBirth !== ''

  const handleSave = () =>
    submit(async () => {
      const id = person.identityNumber.trim()
      if (!member) {
        const body: MemberCreateRequest = {
          fullName: person.fullName.trim(),
          dateOfBirth: person.dateOfBirth,
          gender: person.gender,
          relationshipToHead: relationship.trim(),
          ...(id ? { identityNumber: id } : {}),
          ...(eventType ? { registrationEvent: { eventType, eventDate, ...(note.trim() ? { note: note.trim() } : {}) } } : {}),
        }
        onSaved(await householdsApi.addMember(householdId, body))
        return
      }
      // Chỉ gửi trường đã đổi.
      const patch: MemberUpdateRequest = {}
      if (person.fullName.trim() !== member.fullName) patch.fullName = person.fullName.trim()
      if (person.dateOfBirth !== member.dateOfBirth) patch.dateOfBirth = person.dateOfBirth
      if (person.gender !== member.gender) patch.gender = person.gender
      if (id !== (member.identityNumber ?? '')) patch.identityNumber = id || null
      if (!isHead && relationship.trim() !== member.relationshipToHead) patch.relationshipToHead = relationship.trim()
      if (Object.keys(patch).length === 0) {
        onClose()
        return
      }
      onSaved(await householdsApi.updateMember(member.id, patch))
    }, member ? 'Không lưu được nhân khẩu.' : 'Không thêm được nhân khẩu.')

  return (
    <DrawerShell
      kicker={member ? 'Sửa nhân khẩu' : `Thêm nhân khẩu · căn ${apartmentCode}`}
      title={member ? member.fullName : 'Nhân khẩu mới'}
      onClose={onClose}
    >
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <PersonFields value={person} onChange={(patch) => setPerson((p) => ({ ...p, ...patch }))} />

        <label className={LABEL_CLASS}>
          Quan hệ với chủ hộ
          {isHead ? (
            <input type="text" value="Chủ hộ" disabled className={cn(INPUT_CLASS, 'opacity-60')} />
          ) : (
            <>
              <input
                type="text"
                list="relationship-options"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                maxLength={50}
                className={INPUT_CLASS}
              />
              <datalist id="relationship-options">
                {RELATIONSHIPS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </>
          )}
          {isHead && <span className={HINT_CLASS}>Đổi chủ hộ làm bằng biến động "Đổi chủ hộ".</span>}
        </label>

        {!member && (
          <fieldset className="m-0 space-y-[12px] border-0 border-t border-[var(--line-divider)] p-0 pt-[14px]">
            <legend className="float-left text-[13px] font-semibold text-[var(--text-primary)]">Ghi biến động</legend>
            <div className="clear-both" />
            <select value={eventType} onChange={(e) => setEventType(e.target.value as typeof eventType)} className={cn(INPUT_CLASS, 'w-full')}>
              <option value="CHUYEN_DEN">Chuyển đến</option>
              <option value="SINH_MOI">Sinh mới</option>
              <option value="">Không ghi (bổ sung hồ sơ)</option>
            </select>
            {eventType && (
              <div className="grid grid-cols-2 gap-[12px]">
                <label className={LABEL_CLASS}>
                  Ngày
                  <input type="date" value={eventDate} max={todayIso()} onChange={(e) => setEventDate(e.target.value)} className={INPUT_CLASS} />
                </label>
                <label className={LABEL_CLASS}>
                  Ghi chú
                  <input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} className={INPUT_CLASS} />
                </label>
              </div>
            )}
          </fieldset>
        )}

        <FormError message={error ?? (touched ? problem : null)} />
      </div>
      <DrawerFooter
        onCancel={onClose}
        primaryLabel={saving ? 'Đang lưu…' : member ? 'Lưu' : 'Thêm nhân khẩu'}
        onPrimary={handleSave}
        disabled={!!problem || saving}
      />
    </DrawerShell>
  )
}
