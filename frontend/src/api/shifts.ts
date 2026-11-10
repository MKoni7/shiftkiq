import api from '../lib/axios'
import type { Shift, ShiftTemplate } from '../types'

export const shiftsApi = {
  list: (params?: { week_start?: string; week_end?: string; open_only?: boolean }) =>
    api.get<Shift[]>('/shifts/', { params }).then((r) => r.data),

  listOpen: () => api.get<Shift[]>('/shifts/open').then((r) => r.data),
  /** Why each open spot this week is open, and who to offer it to (managers). */
  openReasons: (week_start: string) =>
    api.get<OpenSpotReason[]>('/shifts/open/reasons', { params: { week_start } }).then((r) => r.data),

  create: (payload: Partial<Shift>) =>
    api.post<Shift>('/shifts/', payload).then((r) => r.data),

  update: (id: string, payload: Partial<Shift>) =>
    api.put<Shift>(`/shifts/${id}`, payload).then((r) => r.data),

  remove: (id: string) => api.delete(`/shifts/${id}`),

  addPerson: (id: string, user_id: string) =>
    api.post<Shift>(`/shifts/${id}/add-person`, null, { params: { user_id } }).then((r) => r.data),

  openForPickup: (id: string) =>
    api.post<Shift>(`/shifts/${id}/open-for-pickup`).then((r) => r.data),

  sickCall: (id: string) =>
    api.post<Shift>(`/shifts/${id}/sick-call`).then((r) => r.data),

  claim: (id: string) =>
    api.post<Shift>(`/shifts/${id}/claim`).then((r) => r.data),

  callOut: (id: string, reason = 'Sick') =>
    api.post<Shift>(`/shifts/${id}/call-out`, null, { params: { reason } }).then((r) => r.data),

  listCallOuts: (days = 7) =>
    api.get<(Shift & { original_worker_name?: string })[]>('/shifts/call-outs', { params: { days } }).then((r) => r.data),

  submitHandover: (id: string, notes: string) =>
    api.put(`/shifts/${id}/handover`, null, { params: { notes } }).then((r) => r.data),

  deleteWeek: (params: { week_start: string; week_end: string }) =>
    api.delete<{ deleted: number }>('/shifts/week', { params }).then((r) => r.data),

  propagateWeek: (week_start: string) =>
    api.post<{ propagated: boolean; shifts_created: number; source_week?: string; reason?: string }>(
      '/shifts/propagate-week', null, { params: { week_start } }
    ).then((r) => r.data),

  // Templates
  listTemplates: () => api.get<ShiftTemplate[]>('/shifts/templates').then((r) => r.data),
  createTemplate: (payload: Partial<ShiftTemplate>) =>
    api.post('/shifts/templates', payload).then((r) => r.data),
  updateTemplate: (id: string, payload: Partial<ShiftTemplate>) =>
    api.put(`/shifts/templates/${id}`, payload).then((r) => r.data),
  deleteTemplate: (id: string) => api.delete(`/shifts/templates/${id}`),
}

export interface OpenSpotReason {
  shift_id: string
  date: string
  /** "Sat Close · Grill · 8 PM – 12 AM" */
  title: string
  role: string
  role_color: string | null
  /** Spots still needed in this slot (a template slot can ask for several people). */
  open_count: number
  /** `shift_id` is an unfilled row that can be posted for pickup (false: it's the filled row; an offer adds a position). */
  can_post: boolean
  is_open_for_pickup: boolean
  reason: string
  suggestion: { label: string; worker_id: string; note: string } | null
}
