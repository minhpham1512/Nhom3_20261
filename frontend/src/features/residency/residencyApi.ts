import type {
  MemberEvent,
  MemberEventCreateRequest,
  MemberEventType,
  ResidenceRecord,
  ResidenceRecordCreateRequest,
  ResidenceRecordListResponse,
  ResidenceRecordType,
} from '@shared'
import { api } from '../../lib/client'
import { useLoadable } from '../households/householdsApi'

/* ---------- Nhãn hiển thị ---------- */

export const EVENT_TYPE_LABEL: Record<MemberEventType, string> = {
  SINH_MOI: 'Sinh mới',
  CHUYEN_DEN: 'Chuyển đến',
  CHUYEN_DI: 'Chuyển đi',
  QUA_DOI: 'Qua đời',
  DOI_CHU_HO: 'Đổi chủ hộ',
}

export const RESIDENCE_TYPE_LABEL: Record<ResidenceRecordType, string> = {
  TAM_TRU: 'Tạm trú',
  TAM_VANG: 'Tạm vắng',
}

/* ---------- Gọi API (xem doc/swagger.yaml, US10, US11) ---------- */

export const residencyApi = {
  listEvents: (memberId: number) => api.get<MemberEvent[]>(`/members/${memberId}/events`).then((r) => r.data),
  createEvent: (memberId: number, body: MemberEventCreateRequest) =>
    api.post<MemberEvent>(`/members/${memberId}/events`, body).then((r) => r.data),
  listRecords: (params: {
    householdId?: number
    memberId?: number
    type?: ResidenceRecordType
    currentOnly?: boolean
    page?: number
    pageSize?: number
  }) => api.get<ResidenceRecordListResponse>('/residence-records', { params }).then((r) => r.data),
  createRecord: (body: ResidenceRecordCreateRequest) =>
    api.post<ResidenceRecord>('/residence-records', body).then((r) => r.data),
}

/* ---------- Hook ---------- */

export function useMemberEvents(memberId: number, version: number) {
  return useLoadable(`${memberId}-${version}`, () => residencyApi.listEvents(memberId))
}

/** Bản ghi tạm trú/tạm vắng của một hộ (100 bản ghi gần nhất là đủ cho một hộ). */
export function useHouseholdResidenceRecords(householdId: number, version: number) {
  return useLoadable(`${householdId}-${version}`, () => residencyApi.listRecords({ householdId, pageSize: 100 }))
}
