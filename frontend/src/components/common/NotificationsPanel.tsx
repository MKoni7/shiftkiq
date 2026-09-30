import { Bell, Check, CheckCheck, Trash2, X } from 'lucide-react'
import { useNotificationStore } from '../../store/notificationStore'
import { useEffect, useRef, useState } from 'react'
import type { Notification } from '../../types'

function capitalizeWords(str: string): string {
  return str.replace(/\b\w/g, (c) => c.toUpperCase())
}

function notificationTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    shift_assigned: 'Shift Assigned',
    shift_cancelled: 'Shift Cancelled',
    shift_updated: 'Shift Updated',
    schedule_published: 'Schedule Published',
    shift_swap_request: 'Swap Request',
    shift_swap_approved: 'Swap Approved',
    shift_swap_rejected: 'Swap Rejected',
    open_shift: 'Open Shift',
    time_off_approved: 'Time Off Approved',
    time_off_rejected: 'Time Off Rejected',
    message: 'Message',
    system: 'System',
  }
  return labels[type] || capitalizeWords(type.replace(/_/g, ' '))
}

function timeAgo(dateString: string): string {
  const now = new Date()
  const date = new Date(dateString)
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString()
}

function resolveNotificationPath(notification: Notification): string | null {
  const type = notification.type
  const meta = notification.meta || {}

  // Route to schedule page for shift-related notifications
  if (
    type === 'shift_assigned' ||
    type === 'shift_cancelled' ||
    type === 'shift_updated' ||
    type === 'schedule_published' ||
    type === 'open_shift'
  ) {
    return '/schedule'
  }

  // Route to shift swaps section
  if (
    type === 'shift_swap_request' ||
    type === 'swap_approved' ||
    type === 'swap_denied' ||
    type === 'shift_swap_approved' ||
    type === 'shift_swap_rejected'
  ) {
    return '/shift-swaps'
  }

  // Route to time-off page
  if (type === 'time_off_approved' || type === 'time_off_rejected') {
    return '/time-off'
  }

  // Route to messages
  if (type === 'message') {
    return '/messages'
  }

  return null
}

interface NotificationsPanelProps {
  onClose: () => void
  onNavigate?: (path: string) => void
}

export default function NotificationsPanel({ onClose, onNavigate }: NotificationsPanelProps) {
  const { notifications, unreadCount, markRead, markAllRead, clearAll, fetch } = useNotificationStore()
  const panelRef = useRef<HTMLDivElement>(null)
  const [dismissedId, setDismissedId] = useState<string | null>(null)

  useEffect(() => {
    fetch()
  }, [fetch])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.is_read) {
      await markRead(notification.id)
    }
    onClose()
    setDismissedId(notification.id)

    const targetPath = resolveNotificationPath(notification)
    if (targetPath && onNavigate) {
      setTimeout(() => {
        setDismissedId(null)
        onNavigate(targetPath)
      }, 150)
    } else {
      setTimeout(() => {
        setDismissedId(null)
      }, 200)
    }
  }

  const handleMarkAllRead = async () => {
    await markAllRead()
  }

  const displayedNotifications = notifications.filter(
    (n) => n.id !== dismissedId
  )

  return (
    <div
      ref={panelRef}
      className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <Bell size={16} className="text-slate-500" />
          <h2 className="text-sm font-semibold text-slate-800">Notifications</h2>
          {unreadCount > 0 && (
            <span className="bg-red-100 text-red-700 text-xs font-medium px-2 py-0.5 rounded-full">
              {unreadCount} unread
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllRead}
              className="flex items-center gap-1 text-xs text-brand-600 hover:text-brand-700 font-medium px-2 py-1 rounded hover:bg-brand-50 transition-colors"
            >
              <CheckCheck size={12} />
              Mark all read
            </button>
          )}
          {displayedNotifications.length > 0 && (
            <button
              onClick={clearAll}
              className="flex items-center gap-1 text-xs text-red-500 hover:text-red-700 font-medium px-2 py-1 rounded hover:bg-red-50 transition-colors"
            >
              <Trash2 size={12} />
              Clear all
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Notifications List */}
      <div className="max-h-80 overflow-y-auto">
        {displayedNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-3">
              <Bell size={20} className="text-slate-400" />
            </div>
            <p className="text-sm text-slate-500 font-medium">No notifications</p>
            <p className="text-xs text-slate-400 mt-1">You're all caught up!</p>
          </div>
        ) : (
          displayedNotifications.slice(0, 20).map((notification) => (
            <button
              key={notification.id}
              onClick={() => handleNotificationClick(notification)}
              className={`w-full text-left px-4 py-3 border-b border-slate-50 hover:bg-slate-50 transition-colors last:border-b-0 ${
                !notification.is_read ? 'bg-blue-50/50' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                    !notification.is_read ? 'bg-blue-500' : 'bg-transparent'
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      {notificationTypeLabel(notification.type)}
                    </span>
                    <span className="text-xs text-slate-400 flex-shrink-0">
                      {timeAgo(notification.created_at)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 mt-0.5 truncate">
                    {notification.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                    {notification.message}
                  </p>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer */}
      {notifications.length > 20 && (
        <div className="px-4 py-2 border-t border-slate-100 bg-slate-50">
          <p className="text-xs text-slate-500 text-center">
            Showing 20 of {notifications.length} notifications
          </p>
        </div>
      )}
    </div>
  )
}
