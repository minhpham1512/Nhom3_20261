import type { DueListResponse, MyHousehold, ReceiptListResponse } from '@shared'
import { api } from '../../lib/client'

/** Cổng cư dân: backend tự lấy hộ theo tài khoản, frontend không gửi mã hộ. */
export const residentApi = {
  household: () => api.get<MyHousehold>('/my-household').then((r) => r.data),
  dues: (params: { outstandingOnly?: boolean; page?: number; pageSize?: number }) =>
    api.get<DueListResponse>('/my-household/dues', { params }).then((r) => r.data),
  receipts: (params: { page?: number; pageSize?: number }) =>
    api.get<ReceiptListResponse>('/my-household/receipts', { params }).then((r) => r.data),
}
