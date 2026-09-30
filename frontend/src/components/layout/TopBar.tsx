import { Bell, Menu, MessageCircle } from 'lucide-react'
import { useNotificationStore } from '../../store/notificationStore'
import { useMessageStore } from '../../store/messageStore'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import NotificationsPanel from '../common/NotificationsPanel'

interface TopBarProps {
  title?: string
  onToggleSidebar?: () => void
}

export default function TopBar({ title, onToggleSidebar }: TopBarProps) {
  const { unreadCount, fetch } = useNotificationStore()
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const { unreadCount: msgUnread, fetchUnread } = useMessageStore()
  const { user } = useAuthStore()
  const navigate = useNavigate()

  useEffect(() => {
    fetch()
    fetchUnread()
    const interval = setInterval(() => { fetch(); fetchUnread() }, 30_000)
    return () => clearInterval(interval)
  }, [fetch, fetchUnread])

  const messagesPath = user?.role === 'admin' ? '/admin/messages' : user?.role === 'manager' ? '/manager/messages' : '/worker/messages'

  return (
    <header className="h-14 bg-white border-b border-slate-200 flex items-center justify-between px-4 md:px-6">
      <div className="flex items-center gap-3">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-2 -ml-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <Menu size={20} />
          </button>
        )}
        <h1 className="text-sm font-semibold text-slate-500 uppercase tracking-wider">{title}</h1>
      </div>
      <div className="flex items-center gap-1">
        <button
          onClick={() => navigate(messagesPath)}
          className="relative p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
        >
          <MessageCircle size={20} />
          {msgUnread > 0 && (
            <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white text-[10px] font-bold">
              {msgUnread > 9 ? '9+' : msgUnread}
            </span>
          )}
        </button>
        <div className="relative">
          <button
            onClick={() => setNotificationsOpen((o) => !o)}
            className={`relative p-2 rounded-lg transition-colors ${
              notificationsOpen
                ? 'text-slate-700 bg-slate-100'
                : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100'
            }`}
            data-tutorial="topbar-notifications"
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          {notificationsOpen && (
            <NotificationsPanel
              onClose={() => setNotificationsOpen(false)}
              onNavigate={(path) => {
                setNotificationsOpen(false)
                navigate(path)
              }}
            />
          )}
        </div>
      </div>
    </header>
  )
}
