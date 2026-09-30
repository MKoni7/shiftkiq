import api from '../lib/axios'
import type { TimeOffRequest } from '../types'

export const timeOffApi = {
  listMy: () => api.get<TimeOffRequest[]>('/time-off/').then((r) => r.data),
  create: (payload: { start_date: string; end_date: string; reason?: string }) =>
    api.post<TimeOffRequest>('/time-off/', payload).then((r) => r.data),
  listAll: (status?: string) =>
    api.get<TimeOffRequest[]>('/time-off/all', { params: { status } }).then((r) => r.data),
  review: (id: string, payload: { status: string; manager_notes?: string }) =>
    api.put(`/time-off/${id}/review`, payload).then((r) => r.data),
}
