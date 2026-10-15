import { useState, useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Send, Plus, ArrowLeft, MessageCircle, Search, Users, Hash, UserPlus, UserMinus, Settings, Check, CheckCheck } from 'lucide-react'
import { messagesApi } from '../../api/messages'
import { usersApi } from '../../api/users'
import { useAuthStore } from '../../store/authStore'
import { useMessageStore } from '../../store/messageStore'
import type { ConversationItem, MessageItem, User } from '../../types'
import { Modal } from '../../ui'
import { showErrorToast, showToast } from '../../lib/toast'

const isManager = (role: string) => ['manager', 'owner', 'admin'].includes(role)

export default function MessagesPage() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const { fetchUnread } = useMessageStore()
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [search, setSearch] = useState('')

  const { data: conversations = [], isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: messagesApi.listConversations,
    refetchInterval: 10_000,
  })

  // Auto-load team chat
  const { data: teamChat } = useQuery({
    queryKey: ['team-chat'],
    queryFn: messagesApi.getTeamChat,
  })

  // Merge team chat into conversations if not already present
  const allConvos = (() => {
    if (!teamChat) return conversations
    const hasTeam = conversations.some((c) => c.id === teamChat.id)
    return hasTeam ? conversations : [teamChat, ...conversations]
  })()

  const filteredConvos = allConvos.filter((c) => {
    if (!search) return true
    const q = search.toLowerCase()
    const names = c.participants.map((p) => p.full_name.toLowerCase()).join(' ')
    return names.includes(q) || (c.title && c.title.toLowerCase().includes(q))
  })

  // Sort: team chat first, then by last message
  const sortedConvos = [...filteredConvos].sort((a, b) => {
    if (a.is_team_chat && !b.is_team_chat) return -1
    if (!a.is_team_chat && b.is_team_chat) return 1
    return 0
  })

  const getConversationName = (conv: ConversationItem) => {
    if (conv.is_team_chat) return '🏢 Team Chat'
    if (conv.title) return conv.title
    const others = conv.participants.filter((p) => p.user_id !== user?.id)
    return others.map((p) => p.full_name).join(', ') || 'Conversation'
  }

  const getConversationIcon = (conv: ConversationItem) => {
    if (conv.is_team_chat) return <Hash size={14} className="inline mr-1 text-emerald-500" />
    if (conv.is_group) return <Users size={14} className="inline mr-1 text-slate-400" />
    return null
  }

  return (
    <div className="flex h-[calc(100vh-3.5rem)] -m-4 md:-m-6">
      {/* Conversation list */}
      <div className={`w-full md:w-80 lg:w-96 border-r border-slate-200 bg-white flex flex-col ${selectedConvId ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold text-slate-800">Messages</h2>
            <button
              onClick={() => setShowNew(true)}
              className="p-2 text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
              title="New conversation"
            >
              <Plus size={20} />
            </button>
          </div>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search conversations..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-9 text-sm w-full"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoading ? (
            <p className="text-center text-slate-400 text-sm py-8">Loading...</p>
          ) : sortedConvos.length === 0 ? (
            <div className="text-center py-12 px-4">
              <MessageCircle size={32} className="mx-auto text-slate-300 mb-3" />
              <p className="text-slate-400 text-sm">No conversations yet</p>
              <button onClick={() => setShowNew(true)} className="btn-primary text-sm mt-3">
                Start a conversation
              </button>
            </div>
          ) : (
            sortedConvos.map((conv) => (
              <button
                key={conv.id}
                onClick={() => setSelectedConvId(conv.id)}
                className={`w-full text-left px-4 py-3 border-b border-slate-100 hover:bg-slate-50 transition-colors ${
                  selectedConvId === conv.id ? 'bg-brand-50' : ''
                } ${conv.is_team_chat ? 'bg-emerald-50/50' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-slate-800 truncate flex-1">
                    {getConversationIcon(conv)}
                    {getConversationName(conv)}
                  </p>
                  {conv.unread_count > 0 && (
                    <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white text-[10px] font-bold shrink-0">
                      {conv.unread_count > 9 ? '9+' : conv.unread_count}
                    </span>
                  )}
                </div>
                {conv.last_message && (
                  <p className={`text-xs mt-1 truncate ${conv.unread_count > 0 ? 'text-slate-700 font-medium' : 'text-slate-400'}`}>
                    {conv.last_message.sender_id === user?.id ? 'You: ' : `${conv.last_message.sender_name.split(' ')[0]}: `}
                    {conv.last_message.body}
                  </p>
                )}
                {conv.last_message && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    {format(new Date(conv.last_message.created_at), 'MMM d, h:mm a')}
                  </p>
                )}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat area */}
      <div className={`flex-1 flex flex-col bg-slate-50 ${!selectedConvId ? 'hidden md:flex' : 'flex'}`}>
        {selectedConvId ? (
          <ChatView
            convId={selectedConvId}
            onBack={() => setSelectedConvId(null)}
            onMessageSent={() => {
              qc.invalidateQueries({ queryKey: ['conversations'] })
              fetchUnread()
            }}
          />
        ) : (
          <div className="flex-1 flex items-center justify-center text-slate-400">
            <div className="text-center">
              <MessageCircle size={48} className="mx-auto mb-3 opacity-50" />
              <p className="text-sm">Select a conversation to start messaging</p>
            </div>
          </div>
        )}
      </div>

      {/* New conversation modal */}
      <NewConversationModal
        isOpen={showNew}
        onClose={() => setShowNew(false)}
        onCreated={(convId) => {
          setShowNew(false)
          setSelectedConvId(convId)
          qc.invalidateQueries({ queryKey: ['conversations'] })
        }}
      />
    </div>
  )
}

// ── Chat View ───────────────────────────────────────────────────────────────

function ChatView({
  convId,
  onBack,
  onMessageSent,
}: {
  convId: string
  onBack: () => void
  onMessageSent: () => void
}) {
  const { user } = useAuthStore()
  const [message, setMessage] = useState('')
  const [showMembers, setShowMembers] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const qc = useQueryClient()

  const { data: conversation } = useQuery({
    queryKey: ['conversation', convId],
    queryFn: () => messagesApi.getConversation(convId),
  })

  const { data: messages = [], refetch: refetchMessages } = useQuery({
    queryKey: ['messages', convId],
    queryFn: () => messagesApi.listMessages(convId),
    refetchInterval: 5_000,
  })

  const sendMsg = useMutation({
    mutationFn: (body: string) => messagesApi.sendMessage(convId, body),
    onSuccess: () => {
      setMessage('')
      refetchMessages()
      onMessageSent()
    },
    onError: () => showErrorToast('Failed to send message'),
  })

  useEffect(() => {
    // Scroll to bottom when messages change
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages])

  useEffect(() => {
    // Mark as read when opening
    messagesApi.markRead(convId).catch(() => {})
  }, [convId])

  const handleSend = () => {
    const body = message.trim()
    if (!body) return
    sendMsg.mutate(body)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  const getTitle = () => {
    if (!conversation) return 'Loading...'
    if (conversation.is_team_chat) return '🏢 Team Chat'
    if (conversation.title) return conversation.title
    const others = conversation.participants.filter((p) => p.user_id !== user?.id)
    return others.map((p) => p.full_name).join(', ')
  }

  return (
    <>
      {/* Header */}
      <div className="h-14 bg-white border-b border-slate-200 flex items-center gap-3 px-4 shrink-0">
        <button onClick={onBack} className="md:hidden p-1.5 text-slate-500 hover:text-slate-700 rounded">
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-800 truncate">{getTitle()}</p>
          {conversation && (
            <p className="text-xs text-slate-400">
              {conversation.participants.length} participant{conversation.participants.length !== 1 ? 's' : ''}
            </p>
          )}
        </div>
        {conversation?.is_group && (
          <button
            onClick={() => setShowMembers(true)}
            className="p-1.5 text-slate-500 hover:text-slate-700 rounded"
            title="Manage members"
          >
            <Settings size={18} />
          </button>
        )}
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {messages.map((msg) => (
          <MessageBubble key={msg.id} message={msg} isMine={msg.sender_id === user?.id} />
        ))}
        {messages.length === 0 && (
          <p className="text-center text-slate-400 text-sm py-8">No messages yet. Say hello!</p>
        )}
      </div>

      {/* Input */}
      <div className="bg-white border-t border-slate-200 p-3 shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={1}
            className="input flex-1 resize-none text-sm min-h-[40px] max-h-[120px]"
            style={{ height: 'auto' }}
          />
          <button
            onClick={handleSend}
            disabled={!message.trim() || sendMsg.isPending}
            className="btn-primary p-2.5 shrink-0"
          >
            <Send size={18} />
          </button>
        </div>
      </div>

      {/* Members panel */}
      {conversation?.is_group && (
        <GroupMembersModal
          isOpen={showMembers}
          onClose={() => setShowMembers(false)}
          conversation={conversation}
          onUpdated={() => {
            qc.invalidateQueries({ queryKey: ['conversation', convId] })
            qc.invalidateQueries({ queryKey: ['conversations'] })
          }}
        />
      )}
    </>
  )
}

// ── Group Members Modal ─────────────────────────────────────────────────────

function GroupMembersModal({
  isOpen,
  onClose,
  conversation,
  onUpdated,
}: {
  isOpen: boolean
  onClose: () => void
  conversation: ConversationItem
  onUpdated: () => void
}) {
  const { user } = useAuthStore()
  const [showAddUser, setShowAddUser] = useState(false)
  const [addSearch, setAddSearch] = useState('')
  const canManage = user && isManager(user.role)

  const { data: allUsers = [] } = useQuery({
    queryKey: ['users'],
    queryFn: usersApi.list,
    enabled: isOpen && !!canManage,
  })

  const addMutation = useMutation({
    mutationFn: (userIds: string[]) => messagesApi.addParticipants(conversation.id, userIds),
    onSuccess: () => { onUpdated(); setShowAddUser(false); setAddSearch(''); showToast('Added') },
    onError: () => showErrorToast('Failed to add participant'),
  })

  const removeMutation = useMutation({
    mutationFn: (userId: string) => messagesApi.removeParticipant(conversation.id, userId),
    onSuccess: () => { onUpdated(); showToast('Removed') },
    onError: () => showErrorToast('Failed to remove participant'),
  })

  const participantIds = new Set(conversation.participants.map((p) => p.user_id))
  const availableUsers = allUsers.filter((u) => !participantIds.has(u.id) && u.is_active && u.id !== user?.id)
  const filteredAvailable = availableUsers.filter((u) => {
    if (!addSearch) return true
    const q = addSearch.toLowerCase()
    return u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  })

  return (
    <Modal open={isOpen} onClose={onClose} title={conversation.is_team_chat ? 'Team Chat Members' : 'Group Members'}>
      <div className="space-y-4">
        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {conversation.participants.map((p) => (
            <div key={p.user_id} className="flex items-center justify-between px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {p.full_name} {p.user_id === user?.id && <span className="text-xs text-slate-400">(you)</span>}
                </p>
                <p className="text-xs text-slate-400">{p.role}{p.worker_type_name ? ` • ${p.worker_type_name}` : ''}</p>
              </div>
              {canManage && p.user_id !== user?.id && !conversation.is_team_chat && (
                <button
                  onClick={() => removeMutation.mutate(p.user_id)}
                  className="text-red-400 hover:text-red-600 p-1"
                  title="Remove"
                >
                  <UserMinus size={16} />
                </button>
              )}
            </div>
          ))}
        </div>

        {canManage && !conversation.is_team_chat && (
          <>
            {showAddUser ? (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Search people to add..."
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  className="input w-full text-sm"
                />
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {filteredAvailable.map((u) => (
                    <button
                      key={u.id}
                      onClick={() => addMutation.mutate([u.id])}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 flex items-center justify-between"
                    >
                      <div>
                        <p className="font-medium text-slate-800">{u.full_name}</p>
                        <p className="text-xs text-slate-400">{u.role}</p>
                      </div>
                      <UserPlus size={16} className="text-brand-600" />
                    </button>
                  ))}
                  {filteredAvailable.length === 0 && (
                    <p className="text-center text-slate-400 text-sm py-3">No users available</p>
                  )}
                </div>
                <button className="btn-secondary text-sm w-full" onClick={() => setShowAddUser(false)}>Cancel</button>
              </div>
            ) : (
              <button
                className="btn-secondary text-sm w-full flex items-center justify-center gap-2"
                onClick={() => setShowAddUser(true)}
              >
                <UserPlus size={16} /> Add People
              </button>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

// ── Message Bubble ──────────────────────────────────────────────────────────

function MessageBubble({ message, isMine }: { message: MessageItem; isMine: boolean }) {
  if (message.is_system) {
    return (
      <div className="text-center">
        <p className="text-xs text-slate-400 italic">{message.body}</p>
      </div>
    )
  }

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[75%] ${isMine ? 'order-2' : ''}`}>
        {!isMine && (
          <p className="text-[10px] font-semibold text-slate-500 mb-0.5 px-1">
            {message.sender_name}
          </p>
        )}
        <div
          className={`px-3 py-2 rounded-2xl text-sm ${
            isMine
              ? 'bg-brand-600 text-white rounded-tr-md'
              : 'bg-white text-slate-800 border border-slate-200 rounded-tl-md'
          }`}
        >
          <p className="whitespace-pre-wrap break-words">{message.body}</p>
        </div>
        <div className={`mt-0.5 px-1 flex items-center gap-1 ${isMine ? 'justify-end' : ''}`}>
          <p className="text-[10px] text-slate-400">
            {format(new Date(message.created_at), 'h:mm a')}
          </p>
          {isMine && (
            <span title={message.read ? 'Read' : message.delivered ? 'Delivered' : 'Sent'}>
              {message.read || message.delivered ? (
                <CheckCheck
                  size={12}
                  className={message.read ? 'text-sky-500' : 'text-slate-400'}
                />
              ) : (
                <Check
                  size={12}
                  className="text-slate-300"
                />
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

// ── New Conversation Modal ──────────────────────────────────────────────────

function NewConversationModal({
  isOpen,
  onClose,
  onCreated,
}: {
  isOpen: boolean
  onClose: () => void
  onCreated: (convId: string) => void
}) {
  const { user } = useAuthStore()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [initialMsg, setInitialMsg] = useState('')
  const [groupTitle, setGroupTitle] = useState('')
  const canCreateGroup = user && isManager(user.role)
  const isGroupChat = selected.length > 1

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: usersApi.list,
    enabled: isOpen,
  })

  const createConv = useMutation({
    mutationFn: () =>
      messagesApi.createConversation(
        selected,
        isGroupChat && groupTitle ? groupTitle : undefined,
        initialMsg || undefined,
      ),
    onSuccess: (conv) => {
      setSelected([])
      setInitialMsg('')
      setGroupTitle('')
      setSearch('')
      onCreated(conv.id)
    },
    onError: () => showErrorToast('Failed to create conversation'),
  })

  const filteredUsers = users.filter((u) => {
    if (u.id === user?.id) return false
    if (!u.is_active) return false
    if (!search) return true
    const q = search.toLowerCase()
    return u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
  })

  const toggleUser = (id: string) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  return (
    <Modal open={isOpen} onClose={onClose} title="New Conversation">
      <div className="space-y-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search people..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-9 w-full text-sm"
          />
        </div>

        {selected.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {selected.map((id) => {
              const u = users.find((x) => x.id === id)
              return u ? (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 px-2 py-1 bg-brand-100 text-brand-700 rounded-full text-xs font-medium cursor-pointer"
                  onClick={() => toggleUser(id)}
                >
                  {u.full_name} ×
                </span>
              ) : null
            })}
          </div>
        )}

        <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
          {filteredUsers.map((u) => (
            <button
              key={u.id}
              onClick={() => toggleUser(u.id)}
              className={`w-full text-left px-3 py-2.5 text-sm hover:bg-slate-50 flex items-center justify-between ${
                selected.includes(u.id) ? 'bg-brand-50' : ''
              }`}
            >
              <div>
                <p className="font-medium text-slate-800">{u.full_name}</p>
                <p className="text-xs text-slate-400">{u.role} {u.worker_type_name ? `• ${u.worker_type_name}` : ''}</p>
              </div>
              {selected.includes(u.id) && (
                <span className="text-brand-600 text-lg">✓</span>
              )}
            </button>
          ))}
          {filteredUsers.length === 0 && (
            <p className="text-center text-slate-400 text-sm py-4">No users found</p>
          )}
        </div>

        {isGroupChat && canCreateGroup && (
          <input
            type="text"
            placeholder="Group name (optional)..."
            value={groupTitle}
            onChange={(e) => setGroupTitle(e.target.value)}
            className="input w-full text-sm"
          />
        )}

        {isGroupChat && !canCreateGroup && (
          <p className="text-xs text-amber-600 bg-amber-50 px-3 py-2 rounded-lg">
            Only managers can create group chats. Please select one person for a private message.
          </p>
        )}

        <textarea
          placeholder="Write your first message (optional)..."
          value={initialMsg}
          onChange={(e) => setInitialMsg(e.target.value)}
          className="input w-full text-sm h-16 resize-none"
        />

        <div className="flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>Cancel</button>
          <button
            className="btn-primary"
            disabled={selected.length === 0 || createConv.isPending || (isGroupChat && !canCreateGroup)}
            onClick={() => createConv.mutate()}
          >
            {createConv.isPending ? 'Creating...' : 'Start Conversation'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
