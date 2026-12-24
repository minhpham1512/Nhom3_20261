import React, { useEffect, useMemo, useState } from 'react'
import type { Household, Member } from '@shared'
import { HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { householdsApi } from '../households/householdsApi'
import { isoToDisplay } from '../bluemoon/liveData'
import { useBlueMoon } from '../bluemoon/useBlueMoon'

export interface PickedResident {
  id: number
  fullName: string
}

interface ResidentMemberPickerProps {
  householdId: number | null
  memberId: number | null
  onChangeHousehold: (householdId: number | null) => void
  onChangeMember: (member: PickedResident | null) => void
}

const isLivingMember = (status: string) => status !== 'DA_CHUYEN_DI' && status !== 'DA_QUA_DOI'

/**
 * Chọn căn hộ đang có hộ ở và một nhân khẩu thật đang cư trú trong hộ đó.
 * Tránh trường hợp tạo tài khoản CU_DAN gắn nhầm tên người ngoài vào hộ người khác.
 */
export const ResidentMemberPicker: React.FC<ResidentMemberPickerProps> = ({
  householdId,
  memberId,
  onChangeHousehold,
  onChangeMember,
}) => {
  const { liveMode, households: demoHouseholds } = useBlueMoon()

  const [liveHouseholds, setLiveHouseholds] = useState<Household[]>([])
  const [loadingHouseholds, setLoadingHouseholds] = useState(false)
  const [householdsError, setHouseholdsError] = useState<string | null>(null)

  const [liveMembers, setLiveMembers] = useState<Member[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [membersError, setMembersError] = useState<string | null>(null)

  // Tải danh sách tất cả hộ đang ở (khi liveMode)
  useEffect(() => {
    if (!liveMode) return
    let cancelled = false
    setLoadingHouseholds(true)
    setHouseholdsError(null)
    void (async () => {
      try {
        const all: Household[] = []
        for (let page = 1; ; page += 1) {
          const res = await householdsApi.list({ page, pageSize: 100, status: 'DANG_O' })
          all.push(...res.items)
          if (page * 100 >= res.total || res.items.length === 0) break
        }
        all.sort((a, b) => a.apartmentCode.localeCompare(b.apartmentCode, 'vi'))
        if (!cancelled) setLiveHouseholds(all)
      } catch {
        if (!cancelled) setHouseholdsError('Không tải được danh sách căn hộ đang ở.')
      } finally {
        if (!cancelled) setLoadingHouseholds(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [liveMode])

  // Tải danh sách nhân khẩu đang cư trú của hộ đã chọn (khi liveMode)
  useEffect(() => {
    // Xóa danh sách của hộ trước, để tải lỗi thì không còn chọn nhầm người của hộ đó
    setLiveMembers([])
    if (!liveMode || householdId === null) {
      setMembersError(null)
      return
    }
    let cancelled = false
    setLoadingMembers(true)
    setMembersError(null)
    void householdsApi
      .get(householdId)
      .then((detail) => {
        if (cancelled) return
        const active = (detail.members ?? []).filter((m) => isLivingMember(m.status))
        setLiveMembers(active)
      })
      .catch(() => {
        if (!cancelled) setMembersError('Không tải được danh sách nhân khẩu của hộ này.')
      })
      .finally(() => {
        if (!cancelled) setLoadingMembers(false)
      })
    return () => {
      cancelled = true
    }
  }, [liveMode, householdId])

  const householdOptions = useMemo(() => {
    if (liveMode) {
      return liveHouseholds.map((h) => ({
        id: h.id,
        label: `Căn ${h.apartmentCode}${h.headOfHouseholdName ? ` — ${h.headOfHouseholdName}` : ''}`,
      }))
    }
    return demoHouseholds.map((h) => ({
      id: h.id,
      label: `Căn ${h.apartmentCode} — ${h.headOfHouseholdName}`,
    }))
  }, [liveMode, liveHouseholds, demoHouseholds])

  const memberOptions = useMemo(() => {
    if (householdId === null) return []
    if (liveMode) {
      return liveMembers.map((m) => ({
        id: m.id,
        fullName: m.fullName,
        // Kèm ngày sinh để phân biệt người trùng tên trong hộ
        label: `${m.fullName} (${m.relationshipToHead}, sinh ${isoToDisplay(m.dateOfBirth)})`,
      }))
    }
    const found = demoHouseholds.find((h) => h.id === householdId)
    return (found?.members ?? [])
      .filter((m) => isLivingMember(m.status))
      .map((m) => ({
        id: m.id,
        fullName: m.fullName,
        label: `${m.fullName} (${m.relationshipToHead}, sinh ${m.dateOfBirth})`,
      }))
  }, [liveMode, liveMembers, demoHouseholds, householdId])

  const handleHouseholdSelect = (raw: string) => {
    const nextId = raw ? Number(raw) : null
    onChangeHousehold(nextId)
    onChangeMember(null)
  }

  const handleMemberSelect = (raw: string) => {
    if (!raw) {
      onChangeMember(null)
      return
    }
    const id = Number(raw)
    const found = memberOptions.find((m) => m.id === id)
    onChangeMember(found ? { id: found.id, fullName: found.fullName } : null)
  }

  return (
    <>
      <label className={LABEL_CLASS}>
        Căn hộ / Hộ gia đình
        <select
          value={householdId ?? ''}
          disabled={loadingHouseholds}
          onChange={(e) => handleHouseholdSelect(e.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">{loadingHouseholds ? 'Đang tải danh sách căn hộ…' : '— Chọn căn hộ đang ở —'}</option>
          {householdOptions.map((h) => (
            <option key={h.id} value={h.id}>
              {h.label}
            </option>
          ))}
        </select>
        {householdsError ? (
          <span className="text-[12px] font-normal text-[var(--danger-text)]">{householdsError}</span>
        ) : (
          <span className={HINT_CLASS}>
            Tài khoản chỉ xem được thông tin, xe và khoản phí của hộ này.
          </span>
        )}
      </label>

      <label className={LABEL_CLASS}>
        Nhân khẩu trong hộ
        <select
          value={memberId ?? ''}
          disabled={householdId === null || loadingMembers || memberOptions.length === 0}
          onChange={(e) => handleMemberSelect(e.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">
            {householdId === null
              ? '— Hãy chọn căn hộ trước —'
              : loadingMembers
                ? 'Đang tải nhân khẩu…'
                : membersError
                  ? '— Không tải được nhân khẩu —'
                  : memberOptions.length === 0
                    ? '— Hộ chưa có nhân khẩu đang cư trú —'
                    : '— Chọn nhân khẩu đại diện —'}
          </option>
          {memberOptions.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        {membersError ? (
          <span className="text-[12px] font-normal text-[var(--danger-text)]">{membersError}</span>
        ) : householdId !== null && !loadingMembers && memberOptions.length === 0 ? (
          <span className="text-[12px] font-normal text-[var(--danger-text)]">
            Hộ này chưa có nhân khẩu đang cư trú. Hãy thêm nhân khẩu vào hộ trước khi cấp tài khoản.
          </span>
        ) : (
          <span className={HINT_CLASS}>
            Họ tên tài khoản sẽ tự động lấy theo nhân khẩu được chọn.
          </span>
        )}
      </label>
    </>
  )
}
