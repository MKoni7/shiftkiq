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
}
