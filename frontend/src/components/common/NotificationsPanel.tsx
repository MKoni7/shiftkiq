import { Bell, Check, CheckCheck, Trash2, X } from 'lucide-react'
import { useNotificationStore } from '../../store/notificationStore'
import { useEffect, useRef, useState } from 'react'
import type { Notification } from '../../types'
import { Badge, Button } from '../../ui'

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
      role="dialog"
      aria-label="Notifications"
      className="absolute right-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-1rem))] overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="m-0 text-card-title text-ink">Notifications</h2>
          {unreadCount > 0 && <Badge tone="danger" dot={false}>{unreadCount} unread</Badge>}
        </div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" icon={CheckCheck} onClick={handleMarkAllRead}>Mark all read</Button>
          )}
          {displayedNotifications.length > 0 && (
            <Button variant="ghost" size="sm" icon={Trash2} onClick={clearAll}>Clear all</Button>
          )}
          <Button variant="ghost" size="sm" iconOnly icon={X} aria-label="Close notifications" onClick={onClose} />
        </div>
      </div>

      <div className="max-h-80 overflow-y-auto">
        {displayedNotifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface-subtle">
              <Bell size={20} className="text-ink-subtle" aria-hidden />
            </div>
            <p className="m-0 text-body font-medium text-ink-muted">No notifications</p>
            <p className="m-0 mt-1 text-caption font-normal text-ink-subtle">You're all caught up.</p>
          </div>
        ) : (
          displayedNotifications.slice(0, 20).map((notification) => (
            <button
              key={notification.id}
              onClick={() => handleNotificationClick(notification)}
              className={`w-full border-b border-border px-4 py-3 text-left last:border-b-0 hover:bg-surface-subtle ${
                !notification.is_read ? 'bg-primary-soft' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  aria-label={notification.is_read ? undefined : 'Unread'}
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${!notification.is_read ? 'bg-primary' : 'bg-transparent'}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-caption text-ink-muted">{notificationTypeLabel(notification.type)}</span>
                    <span className="shrink-0 text-caption font-normal text-ink-subtle">{timeAgo(notification.created_at)}</span>
                  </div>
                  <p className="m-0 mt-0.5 truncate text-body font-medium text-ink">{notification.title}</p>
                  <p className="m-0 mt-0.5 line-clamp-2 text-small text-ink-muted">{notification.message}</p>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {notifications.length > 20 && (
        <p className="m-0 border-t border-border bg-surface-subtle px-4 py-2 text-center text-caption font-normal text-ink-muted">
          Showing 20 of {notifications.length} notifications
        </p>
      )}
    </div>
  )
}
