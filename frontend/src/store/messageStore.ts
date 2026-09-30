import { create } from 'zustand'
import { messagesApi } from '../api/messages'
import type { ConversationItem } from '../types'

interface MessageStore {
  conversations: ConversationItem[]
  unreadCount: number
  fetch: () => Promise<void>
  fetchUnread: () => Promise<void>
}

export const useMessageStore = create<MessageStore>((set) => ({
  conversations: [],
  unreadCount: 0,

  fetch: async () => {
    try {
      const data = await messagesApi.listConversations()
      const unread = data.reduce((sum, c) => sum + c.unread_count, 0)
      set({ conversations: data, unreadCount: unread })
    } catch {
      // silent
    }
  },

  fetchUnread: async () => {
    try {
      const count = await messagesApi.unreadCount()
      set({ unreadCount: count })
    } catch {
      // silent
    }
  },
}))
