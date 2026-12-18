import api from '../lib/axios'
import type { User } from '../types'

export interface AdminStats {
  total_organizations: number
  active_organizations: number
  total_users: number
  active_users: number
}

export interface GrowthPoint {
  month: string
  count: number
}

export interface TopOrg {
  id: string
  name: string
  user_count: number
  is_active: boolean
  plan: string | null
  created_at: string
}

export interface AdminAnalytics {
  org_growth: GrowthPoint[]
  user_growth: GrowthPoint[]
  subscription_plans: Record<string, number>
  subscription_statuses: Record<string, number>
  role_distribution: Record<string, number>
  shifts: { total: number; last_30_days: number; by_status: Record<string, number> }
  schedules: { total: number; by_status: Record<string, number>; by_algorithm: Record<string, number> }
  time_off: Record<string, number>
  swaps: Record<string, number>
  top_organizations: TopOrg[]
  last_30_days: {
    new_users: number
    new_orgs: number
    shifts_created: number
    schedules_created: number
    time_off_requests: number
    swap_requests: number
  }
}

export interface AdminAuditLog {
  id: string
  organization_id: string
  organization_name: string
  user_id: string | null
  user_name: string | null
  action: string
  entity_type: string
  entity_id: string | null
  description: string
  details: Record<string, unknown> | null
  created_at: string
}

export interface AdminAuditLogsResponse {
  total: number
  logs: AdminAuditLog[]
}

export interface AdminSearchUser {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  role: string
  is_active: boolean
  organization_id: string
  organization_name: string
  worker_type_name: string | null
  hourly_rate: number | null
  created_at: string
}

export interface AdminUserSearchResponse {
  total: number
  users: AdminSearchUser[]
}

export interface SystemAnnouncement {
  id: string
  title: string
  body: string
  type: 'info' | 'warning' | 'critical'
  is_active: boolean
  expires_at: string | null
  author_name: string | null
  created_at: string
  updated_at: string
}

export interface ActiveAnnouncement {
  id: string
  title: string
  body: string
  type: 'info' | 'warning' | 'critical'
  created_at: string
}

export interface AdminOrg {
  id: string
  name: string
  slug: string
  timezone: string
  invite_code: string
  is_active: boolean
  owner_name: string | null
  owner_email: string | null
  user_count: number
  subscription_plan: string | null
  subscription_status: string | null
  subscription_employee_limit: number | null
}

export interface AdminOrgUser {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  role: string
  is_active: boolean
  worker_type_id: string | null
  worker_type_name: string | null
  hourly_rate: number | null
  max_hours_per_week: number
  created_at: string
}

export interface AdminAccount {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  is_active: boolean
  created_at: string
}

export const adminApi = {
  getStats: () =>
    api.get<AdminStats>('/admin/stats').then((r) => r.data),

  getAnalytics: () =>
    api.get<AdminAnalytics>('/admin/analytics').then((r) => r.data),

  impersonate: (userId: string) =>
    api.post<{ access_token: string; user: User }>(`/admin/impersonate/${userId}`).then((r) => r.data),

  listOrgs: () =>
    api.get<AdminOrg[]>('/admin/organizations').then((r) => r.data),

  createOrg: (payload: {
    org: { name: string; slug: string; timezone?: string }
    owner: { email: string; password: string; first_name: string; last_name: string }
  }) => api.post('/admin/organizations', payload).then((r) => r.data),

  toggleOrg: (orgId: string) =>
    api.put(`/admin/organizations/${orgId}/toggle`).then((r) => r.data),

  listOrgUsers: (orgId: string) =>
    api.get<AdminOrgUser[]>(`/admin/organizations/${orgId}/users`).then((r) => r.data),

  addUserToOrg: (orgId: string, payload: {
    email: string
    password: string
    first_name: string
    last_name: string
    role: string
    phone?: string
    worker_type_id?: string
    hourly_rate?: number
    max_hours_per_week?: number
  }) => api.post(`/admin/organizations/${orgId}/users`, payload).then((r) => r.data),

  toggleUser: (userId: string) =>
    api.delete(`/admin/users/${userId}`),

  listAdmins: () =>
    api.get<AdminAccount[]>('/admin/admins').then((r) => r.data),

  createAdmin: (payload: {
    email: string
    password: string
    first_name: string
    last_name: string
  }) => api.post('/admin/admins', payload).then((r) => r.data),

  toggleAdmin: (adminId: string) =>
    api.put(`/admin/admins/${adminId}/toggle`).then((r) => r.data),

  grantSubscription: (orgId: string, payload: { plan: string; employee_limit?: number }) =>
    api.put(`/admin/organizations/${orgId}/subscription`, payload).then((r) => r.data),

  revokeSubscription: (orgId: string) =>
    api.delete(`/admin/organizations/${orgId}/subscription`).then((r) => r.data),

  resetUserPassword: (userId: string, newPassword: string) =>
    api.put(`/admin/users/${userId}/password`, { new_password: newPassword }).then((r) => r.data),

  updateUserRole: (userId: string, role: 'worker' | 'manager' | 'owner') =>
    api.put(`/admin/users/${userId}/role`, { role }).then((r) => r.data),

  // ── Audit Logs ──
  listAuditLogs: (params?: { org_id?: string; entity_type?: string; action?: string; limit?: number; offset?: number }) =>
    api.get<AdminAuditLogsResponse>('/admin/audit-logs', { params }).then((r) => r.data),

  getAuditFilters: () =>
    api.get<{ entity_types: string[]; actions: string[] }>('/admin/audit-logs/filters').then((r) => r.data),

  // ── User Search ──
  searchUsers: (params?: { q?: string; role?: string; is_active?: boolean; org_id?: string; limit?: number; offset?: number }) =>
    api.get<AdminUserSearchResponse>('/admin/users/search', { params }).then((r) => r.data),

  // ── System Announcements ──
  listAnnouncements: () =>
    api.get<SystemAnnouncement[]>('/admin/announcements').then((r) => r.data),

  createAnnouncement: (payload: { title: string; body: string; type?: string; expires_at?: string }) =>
    api.post('/admin/announcements', payload).then((r) => r.data),

  updateAnnouncement: (id: string, payload: { title?: string; body?: string; type?: string; is_active?: boolean; expires_at?: string }) =>
    api.put(`/admin/announcements/${id}`, payload).then((r) => r.data),

  deleteAnnouncement: (id: string) =>
    api.delete(`/admin/announcements/${id}`),

  getActiveAnnouncements: () =>
    api.get<ActiveAnnouncement[]>('/admin/announcements/active').then((r) => r.data),
}
