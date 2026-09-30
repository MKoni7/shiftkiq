import api from '../lib/axios'
import type { Availability } from '../types'

export const availabilityApi = {
  getMy: (week_start?: string) =>
    api.get<Availability[]>('/availability/', { params: { week_start } }).then((r) => r.data),

  submit: (payload: { week_start: string; slots: Array<{ day_of_week: number; start_time: string; end_time: string; notes?: string }> }) =>
    api.post('/availability/submit', payload).then((r) => r.data),

  getTemplate: () =>
    api.get('/availability/template').then((r) => r.data),

  saveTemplate: (slots: Array<{ day_of_week: number; start_time: string; end_time: string; is_available: boolean }>) =>
    api.post('/availability/template', { slots }).then((r) => r.data),

  getOrgAvailability: (week_start: string) =>
    api.get('/availability/org', { params: { week_start } }).then((r) => r.data),

  managerSubmit: (payload: { worker_id: string; week_start: string; slots: Array<{ day_of_week: number; start_time: string; end_time: string }> }) =>
    api.post('/availability/org/submit', payload).then((r) => r.data),

  // ── Term-based availability ──
  listPeriods: (worker_id?: string) =>
    api.get<PeriodList>('/availability/periods', { params: { worker_id } }).then((r) => r.data),
  createPeriod: (payload: PeriodInput, worker_id?: string) =>
    api.post<PeriodSaveResult>('/availability/periods', payload, { params: { worker_id } }).then((r) => r.data),
  updatePeriod: (id: string, payload: PeriodInput) =>
    api.put<PeriodSaveResult>(`/availability/periods/${id}`, payload).then((r) => r.data),
  deletePeriod: (id: string) =>
    api.delete<{ notice: string | null; impact: Impact }>(`/availability/periods/${id}`).then((r) => r.data),
  listExceptions: (worker_id?: string) =>
    api.get<CantWorkDates[]>('/availability/exceptions', { params: { worker_id } }).then((r) => r.data),
  createException: (payload: { start_date: string; end_date: string; reason?: string }, worker_id?: string) =>
    api.post<{ exception: CantWorkDates; impact: Impact }>('/availability/exceptions', payload, { params: { worker_id } }).then((r) => r.data),
  deleteException: (id: string) => api.delete(`/availability/exceptions/${id}`),
  teamStatus: () => api.get<TeamStatus>('/availability/team-status').then((r) => r.data),
}

export interface PeriodSlot { day_of_week: number; start_time: string; end_time: string }
export interface AvailabilityPeriod {
  id: string
  worker_id: string
  name: string
  start_date: string
  end_date: string | null
  notes: string | null
  slots: PeriodSlot[]
}
export interface PeriodInput { name: string; start_date: string; end_date: string | null; slots: PeriodSlot[] }
export interface Impact { manager_alerted: boolean; shortfalls: string[]; conflicts: Array<{ shift_id: string; date: string; title: string }> }
export interface PeriodSaveResult { period: AvailabilityPeriod; notice: string | null; impact: Impact }
export interface WorkerAvailabilityStatus {
  status: 'up_to_date' | 'ending_soon' | 'missing'
  current: AvailabilityPeriod | null
  next?: AvailabilityPeriod | null
  ends: string | null
  legacy_template?: boolean
}
export interface PeriodList {
  periods: AvailabilityPeriod[]
  lock_days: number
  earliest_change_date: string
  status: WorkerAvailabilityStatus
}
export interface CantWorkDates { id: string; worker_id: string; start_date: string; end_date: string; reason: string | null }
export interface TeamStatus {
  workers: Array<WorkerAvailabilityStatus & { worker_id: string; name: string }>
  summary: { up_to_date: number; ending_soon: number; missing: number }
}
