import React, { useState } from 'react'
import type { UserRole } from '@shared'
import { DrawerFooter, DrawerShell } from '../../components/BlueMoonUI'
import { HINT_CLASS, INPUT_CLASS, LABEL_CLASS } from '../../components/formStyles'
import { ROLE_LABELS } from '../bluemoon/seed'
import { useBlueMoon, type ComputedAccountRow } from '../bluemoon/useBlueMoon'
import { ResidentMemberPicker, type PickedResident } from './ResidentMemberPicker'

/** US05: đổi vai trò; người dùng bị đăng xuất ngay và đăng nhập lại với quyền mới. */
export const ChangeRoleDrawer: React.FC<{ account: ComputedAccountRow; onClose: () => void }> = ({
  account,
  onClose,
}) => {
  const { changeAccountRole } = useBlueMoon()
  const [role, setRole] = useState<UserRole>(account.role)
  const [householdId, setHouseholdId] = useState<number | null>(account.householdId ?? null)
  const [pickedMember, setPickedMember] = useState<PickedResident | null>(
    account.memberId ? { id: account.memberId, fullName: account.fullName } : null,
  )
  const [saving, setSaving] = useState(false)

  const isResident = role === 'CU_DAN'
  const memberId = pickedMember?.id ?? null
  const changed =
    role !== account.role ||
    (isResident && (householdId !== (account.householdId ?? null) || memberId !== (account.memberId ?? null)))

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole)
    if (nextRole !== 'CU_DAN') {
      setHouseholdId(null)
      setPickedMember(null)
    }
  }

  const save = async () => {
    setSaving(true)
    const ok = await changeAccountRole({
      id: account.id,
      username: account.username,
      role,
      householdId: isResident ? (householdId ?? undefined) : undefined,
      memberId: isResident ? (memberId ?? undefined) : undefined,
    })
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <DrawerShell kicker="Đổi vai trò" title={account.username} onClose={onClose}>
      <div className="flex-1 space-y-[16px] overflow-y-auto px-[20px] pt-[18px] pb-[28px]">
        <label className={LABEL_CLASS}>
          Vai trò
          <select value={role} onChange={(e) => handleRoleChange(e.target.value as UserRole)} className={INPUT_CLASS}>
            {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        {isResident && (
          <ResidentMemberPicker
            householdId={householdId}
            memberId={memberId}
            onChangeHousehold={setHouseholdId}
            onChangeMember={setPickedMember}
          />
        )}
        <p className={`m-0 ${HINT_CLASS}`}>
          {pickedMember && isResident ? pickedMember.fullName : account.fullName} sẽ bị đăng xuất ngay và dùng quyền mới ở lần đăng nhập sau.
        </p>
      </div>
      <DrawerFooter
        onCancel={onClose}
        primaryLabel={saving ? 'Đang lưu…' : 'Lưu vai trò'}
        onPrimary={() => void save()}
        disabled={!changed || (isResident && (householdId === null || memberId === null)) || saving}
      />
    </DrawerShell>
  )
}
