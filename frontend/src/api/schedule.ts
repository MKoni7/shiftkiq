import api from '../lib/axios'
import type { ScheduleDraft, AlgorithmResult } from '../types'

export const scheduleApi = {
  list: () => api.get<ScheduleDraft[]>('/schedules/').then((r) => r.data),
  create: (week_start: string) =>
    api.post<ScheduleDraft>('/schedules/', { week_start }).then((r) => r.data),
  get: (id: string) => api.get<ScheduleDraft>(`/schedules/${id}`).then((r) => r.data),
  publish: (id: string) => api.post(`/schedules/${id}/publish`).then((r) => r.data),
  remove: (id: string) => api.delete(`/schedules/${id}`),
}

export const algorithmApi = {
  listAlgorithms: () =>
    api.get<Array<{ key: string; description: string }>>('/algorithm/algorithms').then((r) => r.data),

  run: (payload: { week_start: string; algorithm: string; schedule_id?: string; params: Record<string, unknown> }) =>
    api.post<AlgorithmResult>('/algorithm/run', payload).then((r) => r.data),

  generateFromTemplates: (week_start: string) =>
    api.post('/algorithm/generate-from-templates', null, { params: { week_start } }).then((r) => r.data),
}
