import api from '../lib/axios'
import type { ConversationItem, MessageItem } from '../types'

export const messagesApi = {
  listConversations: () =>
    api.get<ConversationItem[]>('/messages/conversations').then((r) => r.data),

  getConversation: (id: string) =>
    api.get<ConversationItem>(`/messages/conversations/${id}`).then((r) => r.data),

  createConversation: (participant_ids: string[], title?: string, initial_message?: string) =>
    api.post<ConversationItem>('/messages/conversations', { participant_ids, title, initial_message }).then((r) => r.data),

  updateConversation: (id: string, title: string) =>
    api.put<ConversationItem>(`/messages/conversations/${id}`, { title }).then((r) => r.data),

  getTeamChat: () =>
    api.get<ConversationItem>('/messages/team-chat').then((r) => r.data),

  addParticipants: (convId: string, user_ids: string[]) =>
    api.post<ConversationItem>(`/messages/conversations/${convId}/participants`, { user_ids }).then((r) => r.data),

  removeParticipant: (convId: string, userId: string) =>
    api.delete(`/messages/conversations/${convId}/participants/${userId}`).then((r) => r.data),

  listMessages: (convId: string, before?: string) =>
    api.get<MessageItem[]>(`/messages/conversations/${convId}/messages`, { params: { before, limit: 50 } }).then((r) => r.data),

  sendMessage: (convId: string, body: string) =>
    api.post<MessageItem>(`/messages/conversations/${convId}/messages`, { body }).then((r) => r.data),

  markRead: (convId: string) =>
    api.post(`/messages/conversations/${convId}/read`),

  unreadCount: () =>
    api.get<{ count: number }>('/messages/unread-count').then((r) => r.data.count),

  // Push device registration
  registerPushDevice: (token: string, platform: 'ios' | 'web') =>
    api.post('/push/register', { token, platform }),

  unregisterPushDevice: (token: string, platform: 'ios' | 'web') =>
    api.delete('/push/unregister', { data: { token, platform } }),
}
