import api from '../lib/axios'
import type { SwapRequest, ShiftBid } from '../types'

export const swapApi = {
  requestSwap: (payload: { shift_id: string; target_worker_id?: string; reason?: string }) =>
    api.post<SwapRequest & { notified_count: number }>('/shift-requests/swap', payload).then((r) => r.data),

  incoming: () =>
    api.get<Array<SwapRequest & { shift_time?: string }>>('/shift-requests/swap/incoming').then((r) => r.data),

  mySwaps: () => api.get<SwapRequest[]>('/shift-requests/swap/my').then((r) => r.data),
  allSwaps: () => api.get<SwapRequest[]>('/shift-requests/swap/all').then((r) => r.data),

  reviewSwap: (id: string, payload: { status: string; manager_notes?: string }) =>
    api.put(`/shift-requests/swap/${id}/review`, payload).then((r) => r.data),

  placeBid: (payload: { shift_id: string; priority?: number; message?: string }) =>
    api.post<ShiftBid & { outcome: 'approved' | 'pending_approval'; needs_approval_because: string | null }>('/shift-requests/bid', payload).then((r) => r.data),

  whoCanCover: (shift_id: string) =>
    api.get<Array<{ id: string; name: string }>>(`/shift-requests/swap/eligible/${shift_id}`).then((r) => r.data),

  respond: (id: string, accept: boolean) =>
    api.post<SwapRequest>(`/shift-requests/swap/${id}/respond`, { accept }).then((r) => r.data),

  getShiftBids: (shift_id: string) =>
    api.get<ShiftBid[]>(`/shift-requests/bid/shift/${shift_id}`).then((r) => r.data),

  acceptBid: (bid_id: string) =>
    api.post(`/shift-requests/bid/${bid_id}/accept`).then((r) => r.data),
}
