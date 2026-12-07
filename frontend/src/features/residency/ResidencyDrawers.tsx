import React, { useState } from 'react'
import type { Member, ResidenceRecordType } from '@shared'
import { DrawerFooter, DrawerShell } from '../../components/BlueMoonUI'
import { ERROR_HINT_CLASS, HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { cn } from '../../lib/cn'
import { apiErrorMessage } from '../../lib/errors'
import { isoToDisplay, todayIso } from '../bluemoon/liveData'
import { PersonFields } from '../households/HouseholdDrawers'
import { personProblem } from '../households/personRules'
import { GENDERS } from '../households/householdsApi'
import { EVENT_TYPE_LABEL, RESIDENCE_TYPE_LABEL, residencyApi, useMemberEvents } from './residencyApi'

type Gender = (typeof GENDERS)[number]
type WritableEvent = 'CHUYEN_DI' | 'QUA_DOI' | 'DOI_CHU_HO'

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
  return { saving, error, submit }
}

const SECTION_TITLE = 'm-0 text-[13px] font-semibold tracking-[0.05em] uppercase text-[var(--text-secondary)]'
const isGone = (m: Member) => m.status === 'DA_CHUYEN_DI' || m.status === 'DA_QUA_DOI'

/* ---------- Biến động nhân khẩu (US10) ---------- */

export const MemberEventsDrawer: React.FC<{
  member: Member
  /** Nhân khẩu cùng hộ, để chọn chủ hộ mới. */
  householdMembers: Member[]
  canWrite: boolean
  onClose: () => void
  onSaved: (message: string) => void
}> = ({ member, householdMembers, canWrite, onClose, onSaved }) => {
  const [version, setVersion] = useState(0)
  const events = useMemberEvents(member.id, version)
  const writable = canWrite && !isGone(member)

  const eventTypes: WritableEvent[] = member.isHouseholdHead ? ['CHUYEN_DI', 'QUA_DOI', 'DOI_CHU_HO'] : ['CHUYEN_DI', 'QUA_DOI']
  const [eventType, setEventType] = useState<WritableEvent>('CHUYEN_DI')
  const [eventDate, setEventDate] = useState(todayIso())
  const [note, setNote] = useState('')
  // Chủ hộ mới: nhân khẩu khác đang thường trú cùng hộ
  const candidates = householdMembers.filter((m) => m.id !== member.id && m.status === 'THUONG_TRU')
  const [newHeadId, setNewHeadId] = useState<number | ''>(candidates[0]?.id ?? '')
  const { saving, error, submit } = useSubmit()

  const problem = !eventDate
    ? 'Chọn ngày biến động.'
    : eventDate > todayIso()
      ? 'Ngày biến động không được ở tương lai.'
      : eventDate < member.dateOfBirth
        ? 'Ngày biến động không được trước ngày sinh.'
        : !note.trim()
          ? 'Nhập ghi chú (lý do, nơi chuyển đến...).'
          : member.isHouseholdHead && newHeadId === ''
            ? 'Hộ không còn ai thường trú để làm chủ hộ mới.'
            : null

  const handleSave = () =>
    submit(async () => {
      await residencyApi.createEvent(member.id, {
        eventType,
        eventDate,
        note: note.trim(),
        ...(member.isHouseholdHead && newHeadId !== '' ? { newHeadMemberId: newHeadId } : {}),
      })
      setNote('')
      setVersion((v) => v + 1)
      onSaved(`Đã ghi ${EVENT_TYPE_LABEL[eventType].toLowerCase()} cho ${member.fullName}`)
    }, 'Không ghi được biến động.')

  return (
    <DrawerShell kicker="Biến động" title={member.fullName} onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <div>
          <h3 className={cn(SECTION_TITLE, 'mb-[8px]')}>Lịch sử</h3>
          {events.data === null ? (
            <p className={HINT_CLASS}>{events.error ?? 'Đang tải…'}</p>
          ) : events.data.length === 0 ? (
            <p className={HINT_CLASS}>Chưa có biến động nào.</p>
          ) : (
            <ol className="m-0 list-none space-y-[10px] border-l-2 border-[var(--line-divider)] p-0 pl-[14px]">
              {events.data.map((e) => (
                <li key={e.id} className="text-[14px]">
                  <b className="font-semibold">{EVENT_TYPE_LABEL[e.eventType]}</b>
                  <span className="text-[var(--text-secondary)]"> · {isoToDisplay(e.eventDate)}</span>
                  {e.newHeadMemberId && (
                    <span className="block text-[13px]">
                      Chủ hộ mới: {householdMembers.find((m) => m.id === e.newHeadMemberId)?.fullName ?? `#${e.newHeadMemberId}`}
                    </span>
                  )}
                  {e.note && <span className="block text-[13px] text-[var(--text-secondary-strong)]">{e.note}</span>}
                  <span className="block text-[12px] text-[var(--text-muted)]">Ghi bởi {e.recordedByName ?? `#${e.recordedBy}`}</span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {writable && (
          <fieldset className="m-0 space-y-[14px] border-0 border-t border-[var(--line-divider)] p-0 pt-[14px]">
            <legend className={cn(SECTION_TITLE, 'float-left mb-[2px]')}>Ghi biến động mới</legend>
            <div className="clear-both" />
            <div className="grid grid-cols-2 gap-[12px]">
              <label className={LABEL_CLASS}>
                Loại
                <select value={eventType} onChange={(e) => setEventType(e.target.value as WritableEvent)} className={INPUT_CLASS}>
                  {eventTypes.map((t) => (
                    <option key={t} value={t}>
                      {EVENT_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className={LABEL_CLASS}>
                Ngày
                <input type="date" value={eventDate} max={todayIso()} onChange={(e) => setEventDate(e.target.value)} className={INPUT_CLASS} />
              </label>
            </div>
            {member.isHouseholdHead && (
              <label className={LABEL_CLASS}>
                Chủ hộ mới
                <select
                  value={newHeadId}
                  onChange={(e) => setNewHeadId(e.target.value ? Number(e.target.value) : '')}
                  className={INPUT_CLASS}
                >
                  {candidates.length === 0 && <option value="">Không có nhân khẩu thường trú</option>}
                  {candidates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.relationshipToHead})
                    </option>
                  ))}
                </select>
                <span className={HINT_CLASS}>Người đang là chủ hộ nên phải chọn ngay người thay thế.</span>
              </label>
            )}
            <label className={LABEL_CLASS}>
              Ghi chú
              <input type="text" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={INPUT_CLASS} />
            </label>
            {eventType !== 'DOI_CHU_HO' && (
              <p className={cn(HINT_CLASS, 'm-0')}>Nhân khẩu sẽ chuyển sang trạng thái {eventType === 'CHUYEN_DI' ? 'Đã chuyển đi' : 'Đã qua đời'}; hồ sơ vẫn được giữ.</p>
            )}
            <FormError message={error ?? (note ? problem : null)} />
          </fieldset>
        )}
      </div>
      {writable && (
        <DrawerFooter onCancel={onClose} primaryLabel={saving ? 'Đang lưu…' : 'Ghi biến động'} onPrimary={handleSave} disabled={!!problem || saving} />
      )}
    </DrawerShell>
  )
}

/* ---------- Đăng ký tạm trú / tạm vắng (US11) ---------- */

export const ResidenceRecordDrawer: React.FC<{
  householdId: number
  householdMembers: Member[]
  onClose: () => void
  onSaved: (message: string) => void
}> = ({ householdId, householdMembers, onClose, onSaved }) => {
  const [type, setType] = useState<ResidenceRecordType>('TAM_TRU')
  // Tạm trú: người mới (chưa có hồ sơ) hoặc gia hạn cho người đang tạm trú
  const [who, setWho] = useState<'new' | number>('new')
  const [person, setPerson] = useState({ fullName: '', dateOfBirth: '', gender: 'Nam' as Gender, identityNumber: '' })
  const [startDate, setStartDate] = useState(todayIso())
  const [endDate, setEndDate] = useState('')
  const [reason, setReason] = useState('')
  const [address, setAddress] = useState('')
  const { saving, error, submit } = useSubmit()

  const options =
    type === 'TAM_VANG'
      ? householdMembers.filter((m) => m.status === 'THUONG_TRU' || m.status === 'TAM_VANG')
      : householdMembers.filter((m) => m.status === 'TAM_TRU')
  const selected = who === 'new' ? null : (options.find((m) => m.id === who) ?? null)

  const changeType = (t: ResidenceRecordType) => {
    setType(t)
    const first = householdMembers.find((m) => (t === 'TAM_VANG' ? m.status === 'THUONG_TRU' : false))
    setWho(t === 'TAM_VANG' ? (first?.id ?? 'new') : 'new')
  }

  const problem =
    who === 'new' && type === 'TAM_VANG'
      ? 'Hộ không có nhân khẩu thường trú để đăng ký tạm vắng.'
      : who === 'new'
        ? personProblem(person)
        : !selected
          ? 'Chọn nhân khẩu.'
          : null
  const dateProblem = !startDate || !endDate ? 'Chọn ngày bắt đầu và kết thúc.' : endDate < startDate ? 'Ngày kết thúc không được trước ngày bắt đầu.' : null
  const fullProblem = problem ?? dateProblem ?? (!reason.trim() ? 'Nhập lý do.' : null)

  const handleSave = () =>
    submit(async () => {
      const record = await residencyApi.createRecord({
        type,
        householdId,
        ...(who === 'new'
          ? {
              newPerson: {
                fullName: person.fullName.trim(),
                dateOfBirth: person.dateOfBirth,
                gender: person.gender,
                ...(person.identityNumber.trim() ? { identityNumber: person.identityNumber.trim() } : {}),
              },
            }
          : { memberId: who }),
        startDate,
        endDate,
        reason: reason.trim(),
        ...(address.trim() ? { destinationOrPermanentAddress: address.trim() } : {}),
      })
      onSaved(`Đã đăng ký ${RESIDENCE_TYPE_LABEL[type].toLowerCase()} cho ${record.personName}`)
    }, 'Không đăng ký được.')

  return (
    <DrawerShell kicker="Cư trú" title="Đăng ký tạm trú / tạm vắng" onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className={LABEL_CLASS}>
          Loại
          <select value={type} onChange={(e) => changeType(e.target.value as ResidenceRecordType)} className={INPUT_CLASS}>
            <option value="TAM_TRU">Tạm trú (người đến ở tại hộ)</option>
            <option value="TAM_VANG">Tạm vắng (nhân khẩu đi vắng)</option>
          </select>
        </label>

        <label className={LABEL_CLASS}>
          Người đăng ký
          <select
            value={who}
            onChange={(e) => setWho(e.target.value === 'new' ? 'new' : Number(e.target.value))}
            className={INPUT_CLASS}
          >
            {type === 'TAM_TRU' && <option value="new">Người mới (chưa có hồ sơ)</option>}
            {options.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} {type === 'TAM_TRU' ? '(gia hạn)' : ''}
              </option>
            ))}
          </select>
        </label>

        {who === 'new' && type === 'TAM_TRU' && (
          <fieldset className="m-0 space-y-[14px] border-0 border-t border-[var(--line-divider)] p-0 pt-[14px]">
            <legend className={cn(SECTION_TITLE, 'float-left mb-[2px]')}>Người tạm trú</legend>
            <div className="clear-both" />
            <PersonFields value={person} onChange={(patch) => setPerson((p) => ({ ...p, ...patch }))} />
          </fieldset>
        )}

        <div className="grid grid-cols-2 gap-[12px]">
          <label className={LABEL_CLASS}>
            Từ ngày
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className={LABEL_CLASS}>
            Đến ngày
            <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className={INPUT_CLASS} />
          </label>
        </div>
        <label className={LABEL_CLASS}>
          Lý do
          <input type="text" value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} className={INPUT_CLASS} />
        </label>
        <label className={LABEL_CLASS}>
          {type === 'TAM_TRU' ? 'Địa chỉ thường trú' : 'Nơi đến'}
          <input type="text" value={address} maxLength={500} onChange={(e) => setAddress(e.target.value)} className={INPUT_CLASS} />
        </label>
        <FormError message={error ?? (reason || endDate ? fullProblem : null)} />
      </div>
      <DrawerFooter onCancel={onClose} primaryLabel={saving ? 'Đang lưu…' : 'Đăng ký'} onPrimary={handleSave} disabled={!!fullProblem || saving} />
    </DrawerShell>
  )
}
