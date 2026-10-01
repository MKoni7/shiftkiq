import type { ComponentType, ReactNode } from 'react'
import { Bell, Menu, MessageCircle, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'
import { Avatar } from './Person'

/** Render-prop for links so the app can pass react-router's <NavLink>. Defaults to <a>. */
export type LinkComponent = ComponentType<{ href: string; className?: string; 'aria-current'?: 'page'; children: ReactNode }>
const DefaultLink: LinkComponent = ({ href, ...rest }) => <a href={href} {...rest} />

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  /** Things that need action only (requests, unread messages) — never totals. */
  count?: number
  current?: boolean
}
export interface NavGroup {
  title?: string
  items: NavItem[]
}

/** The in-product mark: white Zap on a primary tile. */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-[8px] bg-primary text-on-primary" style={{ width: size, height: size }}>
      <Zap size={Math.round(size * 0.57)} aria-hidden />
    </span>
  )
}

export interface SidebarProps {
  groups: NavGroup[]
  /** Small tag after the wordmark: org/location or role. */
  tag?: string
  footer?: ReactNode
  linkComponent?: LinkComponent
  className?: string
}

/** Grouped app navigation (Schedule / Requests / Team / Settings). Becomes a drawer under 1024px. */
export function Sidebar({ groups, tag, footer, linkComponent: L = DefaultLink, className }: SidebarProps) {
  return (
    <aside className={cn('flex w-sidebar shrink-0 flex-col border-r border-border bg-surface', className)}>
      <div className="flex h-topbar items-center gap-2.5 border-b border-border px-4 text-[17px] font-bold tracking-[-0.02em]">
        <BrandMark />
        Shiftkiq
        {tag && <span className="ml-auto rounded-sm bg-surface-subtle px-1.5 py-0.5 text-[11px] font-medium tracking-normal text-ink-subtle">{tag}</span>}
      </div>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-3">
        {groups.map((g, gi) => (
          <div key={g.title ?? gi} className="flex flex-col gap-0.5">
            {g.title && <div className="px-3 pb-1 pt-3 text-overline uppercase text-ink-subtle">{g.title}</div>}
            {g.items.map((it) => (
              <L
                key={it.href}
                href={it.href}
                aria-current={it.current ? 'page' : undefined}
                className={cn(
                  'flex h-9 items-center gap-2.5 rounded-md px-3 text-body font-medium no-underline',
                  it.current ? 'bg-primary-soft text-primary-soft-ink' : 'text-ink-muted hover:bg-surface-subtle hover:text-ink',
                )}
              >
                <it.icon size={18} aria-hidden />
                {it.label}
                {!!it.count && (
                  <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-danger-solid px-1.5 text-[11px] font-semibold text-on-danger">
                    {it.count > 9 ? '9+' : it.count}
                  </span>
                )}
              </L>
            ))}
          </div>
        ))}
      </nav>
      {footer && <div className="border-t border-border p-3">{footer}</div>}
    </aside>
  )
}

export interface IconButtonProps {
  icon: LucideIcon
  label: string
  count?: number
  onClick?: () => void
  className?: string
}

/** 36px icon button with optional unread count. The count goes into the aria-label. */
export function IconButton({ icon: Icon, label, count, onClick, className }: IconButtonProps) {
  const shown = count && count > 9 ? '9+' : count
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={count ? `${label}, ${count} unread` : label}
      className={cn('relative grid h-9 w-9 place-items-center rounded-md text-ink-muted hover:bg-surface-subtle hover:text-ink', className)}
    >
      <Icon size={20} aria-hidden />
      {!!count && (
        <span className="absolute right-[3px] top-[3px] grid h-4 min-w-4 place-items-center rounded-full bg-danger-solid px-1 text-[10px] font-bold text-on-danger shadow-[0_0_0_2px_var(--surface)]">
          {shown}
        </span>
      )}
    </button>
  )
}

export interface TopBarProps {
  title: ReactNode
  /** Status next to the title: a Badge, the ComplianceBadge. */
  status?: ReactNode
  /** Leading element, e.g. a back link. */
  leading?: ReactNode
  messages?: number
  notifications?: number
  userName?: string
  onMenu?: () => void
  onMessages?: () => void
  onNotifications?: () => void
  className?: string
}

/** Page header: real page title, week-level status, messages, notifications, account. */
export function TopBar({ title, status, leading, messages, notifications, userName, onMenu, onMessages, onNotifications, className }: TopBarProps) {
  return (
    <header className={cn('flex h-topbar shrink-0 items-center gap-3 border-b border-border bg-surface px-4 md:px-6', className)}>
      {onMenu && <IconButton icon={Menu} label="Open menu" onClick={onMenu} className="-ml-2 lg:hidden" />}
      {leading}
      <h1 className="m-0 truncate text-section-title">{title}</h1>
      {status}
      <div className="ml-auto flex items-center gap-1">
        {messages !== undefined && <IconButton icon={MessageCircle} label="Messages" count={messages} onClick={onMessages} />}
        {notifications !== undefined && <IconButton icon={Bell} label="Notifications" count={notifications} onClick={onNotifications} />}
        {userName && <Avatar name={userName} className="ml-2" />}
      </div>
    </header>
  )
}

export interface TabBarItem {
  label: string
  href: string
  icon: LucideIcon
  current?: boolean
  count?: number
}

/** Mobile bottom navigation, 64px tall, ≤5 items. */
export function TabBar({ items, linkComponent: L = DefaultLink, className }: { items: TabBarItem[]; linkComponent?: LinkComponent; className?: string }) {
  return (
    <nav aria-label="Main" className={cn('flex shrink-0 border-t border-border bg-surface pb-2', className)}>
      {items.map((it) => (
        <L
          key={it.label}
          href={it.href}
          aria-current={it.current ? 'page' : undefined}
          className={cn(
            'relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium leading-[14px] no-underline',
            it.current ? 'text-primary' : 'text-ink-subtle',
          )}
        >
          <it.icon size={22} aria-hidden />
          {!!it.count && (
            <span className="absolute left-[calc(50%+6px)] top-2 h-4 min-w-4 rounded-full bg-danger-solid px-1 text-center text-[10px] font-bold leading-4 text-on-danger">
              {it.count}
            </span>
          )}
          {it.label}
        </L>
      ))}
    </nav>
  )
}
