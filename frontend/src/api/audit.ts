import api from '../lib/axios'

export interface AuditLogEntry {
  id: string
  user_id: string | null
  user_name: string | null
  action: string
  entity_type: string
  entity_id: string | null
  description: string
  /** Short sentence with the actor's first name, for activity feeds. */
  summary: string
  details: Record<string, unknown> | null
  created_at: string
}

interface AuditResponse {
  total: number
  logs: AuditLogEntry[]
}

export const auditApi = {
  list: (params?: { entity_type?: string; action?: string; limit?: number; offset?: number }) =>
    api.get<AuditResponse>('/audit/', { params }).then((r) => r.data),
}
