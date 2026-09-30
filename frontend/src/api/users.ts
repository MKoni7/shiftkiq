import api from '../lib/axios'
import type { User, NotificationPreferences } from '../types'

export const usersApi = {
  list: () => api.get<User[]>('/users/').then((r) => r.data),
  create: (payload: Partial<User>) =>
    api.post<User>('/users/', payload).then((r) => r.data),
  update: (id: string, payload: Partial<User>) =>
    api.put<User>(`/users/${id}`, payload).then((r) => r.data),
  deactivate: (id: string) => api.delete(`/users/${id}`),
  updateMe: (payload: Record<string, unknown>) =>
    api.put<User>('/users/me', payload).then((r) => r.data),
  changePassword: (current_password: string, new_password: string) =>
    api.put('/users/me/password', { current_password, new_password }).then((r) => r.data),
  getPreferences: () =>
    api.get<NotificationPreferences>('/users/me/preferences').then((r) => r.data),
  updatePreferences: (prefs: Partial<NotificationPreferences>) =>
    api.put<NotificationPreferences>('/users/me/preferences', prefs).then((r) => r.data),
}
