import { create } from 'zustand'
import api from '../lib/axios'
import type { Notification } from '../types'

interface NotificationStore {
  notifications: Notification[]
  unreadCount: number
  fetch: () => Promise<void>
  markRead: (id: string) => void
  markAllRead: () => void
  clearAll: () => Promise<void>
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  notifications: [],
  unreadCount: 0,

  fetch: async () => {
    try {
      const { data } = await api.get<Notification[]>('/notifications/')
      const unread = data.filter((n) => !n.is_read).length
      set({ notifications: data, unreadCount: unread })
    } catch {
      // silent
    }
  },

  markRead: async (id: string) => {
    await api.post(`/notifications/${id}/read`)
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, is_read: true } : n,
      ),
      unreadCount: Math.max(0, state.unreadCount - 1),
    }))
  },

  markAllRead: async () => {
    await api.post('/notifications/read-all')
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, is_read: true })),
      unreadCount: 0,
    }))
  },

  clearAll: async () => {
    await api.delete('/notifications/clear')
    set({ notifications: [], unreadCount: 0 })
  },
}))
