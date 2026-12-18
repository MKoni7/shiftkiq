import { useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { HelpCircle, LogOut } from 'lucide-react'
import { AppShell, PersonChip, Sidebar, TabBar, TopBar, type LinkComponent, type NavGroup } from '../../ui'
import { useAuthStore } from '../../store/authStore'
import { useMessageStore } from '../../store/messageStore'
import { useNotificationStore } from '../../store/notificationStore'
import { useTutorialStore } from '../../store/tutorialStore'
import { swapApi } from '../../api/swap'
import { timeOffApi } from '../../api/timeOff'
import NotificationsPanel from '../common/NotificationsPanel'
import { EXTRA_TITLES, type PortalNavGroup, type PortalNavItem, type PortalTab } from './nav'
import { PageHeaderProvider } from './PageHeader'
import { usePageHeaderState } from './pageHeaderContext'

export interface PortalLayoutProps {
  nav: PortalNavGroup[]
  /** Phone bottom navigation (under 1024px). */
  tabs?: PortalTab[]
  /** Open the sidebar as a drawer on phones (managers and admins; workers use the TabBar only). */
  drawer?: boolean
  /** Small tag after the wordmark. */
  tag?: string
  /** Base path, e.g. "/manager", for profile and messages links. */
  base: string
}

type Counts = Record<NonNullable<PortalNavItem['count']>, number>

/** Live counts for the nav: unread messages, and requests waiting for a manager's decision. */
function useNavCounts(isManager: boolean): Counts {
  const { unreadCount: messages } = useMessageStore()
  const { data: swaps = [] } = useQuery({ queryKey: ['swaps', 'all'], queryFn: swapApi.allSwaps, enabled: isManager, refetchInterval: 60_000 })
  const { data: timeOff = [] } = useQuery({ queryKey: ['time-off', 'pending'], queryFn: () => timeOffApi.listAll('pending'), enabled: isManager, refetchInterval: 60_000 })
  const pendingSwaps = swaps.filter((s) => s.status === 'pending_approval').length
  return { messages, swaps: pendingSwaps, timeOff: timeOff.length, approvals: pendingSwaps + timeOff.length }
}

/** Router link for the design-system Sidebar/TabBar, carrying the guided tour's data-tutorial id. */
function makeLink(tutorialIds: Record<string, string | undefined>, onNavigate?: () => void): LinkComponent {
  return function PortalLink({ href, className, children, ...rest }) {
    return (
      <NavLink to={href} className={className} aria-current={rest['aria-current']} data-tutorial={tutorialIds[href]} onClick={onNavigate}>
        {children}
      </NavLink>
    )
  }
}

/** Shell for the manager, worker and admin portals: AppShell on desktop, drawer and/or TabBar on phones. */
export default function PortalLayout(props: PortalLayoutProps) {
  return (
    <PageHeaderProvider>
      <PortalShell {...props} />
    </PageHeaderProvider>
  )
}

function PortalShell({ nav, tabs, drawer = true, tag, base }: PortalLayoutProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuthStore()
  const { startTutorial } = useTutorialStore()
  const { unreadCount: notifications, fetch: fetchNotifications } = useNotificationStore()
  const { fetchUnread: fetchMessages } = useMessageStore()
  const header = usePageHeaderState()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const isManager = user?.role === 'manager' || user?.role === 'owner'
  const counts = useNavCounts(isManager)

  // Notifications and messages poll every 30 seconds, as before.
  useEffect(() => {
    fetchNotifications()
    fetchMessages()
    const id = setInterval(() => { fetchNotifications(); fetchMessages() }, 30_000)
    return () => clearInterval(id)
  }, [fetchNotifications, fetchMessages])

  useEffect(() => { setDrawerOpen(false); setPanelOpen(false) }, [pathname])
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [drawerOpen])

  const items = nav.flatMap((g) => g.items)
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(`${href}/`)
  const currentItem = items.find((i) => isCurrent(i.href))
  const title = header.title ?? currentItem?.title ?? currentItem?.label ?? EXTRA_TITLES[pathname.split('/')[2] ?? ''] ?? ''
  const tutorialIds = Object.fromEntries(items.map((i) => [i.href, i.tutorial]))

  const groups: NavGroup[] = nav.map((g) => ({
    title: g.title,
    items: g.items.map((i) => ({ label: i.label, href: i.href, icon: i.icon, current: isCurrent(i.href), count: i.count ? counts[i.count] : undefined })),
  }))

  const footer: ReactNode = (
    <div className="flex flex-col gap-0.5">
      <NavLink to={`${base}/profile`} className="flex items-center rounded-md px-2 py-1.5 no-underline hover:bg-surface-subtle">
        <PersonChip name={user?.full_name ?? ''} meta={user?.email} />
      </NavLink>
      <button type="button" onClick={() => user && startTutorial(user.role)} className="flex h-9 items-center gap-2.5 rounded-md px-3 text-body font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink">
        <HelpCircle size={18} aria-hidden /> Guided tour
      </button>
      <button type="button" onClick={() => { logout(); navigate('/login') }} className="flex h-9 items-center gap-2.5 rounded-md px-3 text-body font-medium text-ink-muted hover:bg-surface-subtle hover:text-ink">
        <LogOut size={18} aria-hidden /> Sign out
      </button>
    </div>
  )

  const sidebar = (onNavigate?: () => void) => (
    <div data-tutorial="sidebar" className="flex h-full">
      <Sidebar groups={groups} tag={tag} footer={footer} linkComponent={makeLink(tutorialIds, onNavigate)} className="h-full" />
    </div>
  )

  const topbar = (
    <div className="relative">
      <TopBar
        title={title}
        status={header.status}
        leading={header.leading}
        messages={counts.messages}
        notifications={notifications}
        userName={user?.full_name}
        onMenu={drawer ? () => setDrawerOpen(true) : undefined}
        onMessages={() => navigate(`${base}/messages`)}
        onNotifications={() => setPanelOpen((o) => !o)}
      />
      {panelOpen && (
        <div className="absolute right-2 top-full z-50 h-0 w-0">
          <NotificationsPanel onClose={() => setPanelOpen(false)} onNavigate={(path) => { setPanelOpen(false); navigate(path) }} />
        </div>
      )}
    </div>
  )

  return (
    <>
      <AppShell
        sidebar={<div className="sticky top-0 flex h-screen">{sidebar()}</div>}
        topbar={topbar}
        footer={header.footer}
        footerClassName={tabs ? 'bottom-16 lg:bottom-0' : undefined}
      >
        <Outlet />
        {/* Room for the fixed TabBar on phones */}
        {tabs && <div aria-hidden className="h-16 shrink-0 lg:hidden" />}
      </AppShell>

      {drawer && drawerOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <div className="absolute inset-0 bg-overlay" onClick={() => setDrawerOpen(false)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 flex shadow-lg">
            {sidebar(() => setDrawerOpen(false))}
          </div>
        </div>
      )}

      {tabs && (
        <TabBar
          className="fixed inset-x-0 bottom-0 z-40 lg:hidden"
          linkComponent={makeLink({})}
          items={tabs.map((t) => ({ label: t.label, href: t.href, icon: t.icon, current: isCurrent(t.href), count: t.count ? counts[t.count] || undefined : undefined }))}
        />
      )}
    </>
  )
}
