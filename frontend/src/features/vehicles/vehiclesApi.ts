import type { Vehicle, VehicleCreateRequest, VehicleListResponse, VehicleType } from '@shared'
import { api } from '../../lib/client'

export const VEHICLE_LABEL: Record<VehicleType, string> = {
  XE_MAY: 'Xe máy',
  O_TO: 'Ô tô',
  XE_DAP: 'Xe đạp',
}
export const VEHICLE_TYPES = Object.keys(VEHICLE_LABEL) as VehicleType[]

/** US28 (xem doc/swagger.yaml). */
export const vehiclesApi = {
  list: (params: {
    active?: boolean
    vehicleType?: VehicleType
    plateNumber?: string
    page?: number
    pageSize?: number
  }) => api.get<VehicleListResponse>('/vehicles', { params }).then((r) => r.data),
  register: (body: VehicleCreateRequest) => api.post<Vehicle>('/vehicles', body).then((r) => r.data),
  cancel: (id: number, cancelledAt: string) =>
    api.post<Vehicle>(`/vehicles/${id}/cancel`, { cancelledAt }).then((r) => r.data),
}
