import api from '../lib/axios'
import type { CustomRole } from '../types'

export interface CustomRolePayload {
  name: string
  description?: string | null
  color?: string
  can_manage_schedule?: boolean
  can_manage_employees?: boolean
  can_approve_requests?: boolean
  can_view_reports?: boolean
  can_manage_settings?: boolean
  can_manage_billing?: boolean
}

export const rolesApi = {
  list: (): Promise<CustomRole[]> =>
    api.get('/roles/').then(r => r.data),

  create: (payload: CustomRolePayload): Promise<CustomRole> =>
    api.post('/roles/', payload).then(r => r.data),

  update: (id: string, payload: Partial<CustomRolePayload>): Promise<CustomRole> =>
    api.put(`/roles/${id}`, payload).then(r => r.data),

  /** Every role id, highest privilege first. */
  reorder: (ids: string[]): Promise<CustomRole[]> =>
    api.put('/roles/reorder', { ids }).then(r => r.data),

  remove: (id: string): Promise<void> =>
    api.delete(`/roles/${id}`).then(r => r.data),
}
