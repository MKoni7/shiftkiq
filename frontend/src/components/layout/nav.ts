import {
  ArrowLeftRight, BarChart3, Building2, Calendar, CalendarCheck, CalendarHeart, ClipboardCheck, ClipboardList, Clock,
  CreditCard, FileText, History, Home, LayoutDashboard, Megaphone, MessageCircle, Newspaper, Scale, Search, ShieldCheck,
  Tag, Timer, User, Users, type LucideIcon,
} from 'lucide-react'

/** One sidebar destination. `tutorial` is the data-tutorial id the guided tour points at. */
export interface PortalNavItem {
  label: string
  href: string
  icon: LucideIcon
  tutorial?: string
  /** Which live count to show: unread messages or requests waiting for a decision. */
  count?: 'messages' | 'swaps' | 'timeOff' | 'approvals'
  /** Page title in the top bar (defaults to the label). */
  title?: string
}

export interface PortalNavGroup {
  title?: string
  items: PortalNavItem[]
}

export interface PortalTab {
  label: string
  href: string
  icon: LucideIcon
  count?: PortalNavItem['count']
}

/** Manager and owner: grouped Schedule / Requests / Team / Settings, every existing route kept. */
export const managerNav: PortalNavGroup[] = [
  { title: 'Schedule', items: [
    { label: 'Today', href: '/manager/dashboard', icon: LayoutDashboard, tutorial: 'sidebar-dashboard' },
    { label: 'Schedule', href: '/manager/schedule', icon: Calendar, tutorial: 'sidebar-schedule' },
    { label: 'Shift templates', href: '/manager/templates', icon: FileText, tutorial: 'sidebar-templates' },
    { label: 'Holidays', href: '/manager/holidays', icon: CalendarHeart, tutorial: 'sidebar-holidays' },
  ] },
  { title: 'Requests', items: [
    { label: 'Shift requests', href: '/manager/shift-swaps', icon: ArrowLeftRight, tutorial: 'sidebar-shift-swaps', count: 'swaps' },
    { label: 'Time off', href: '/manager/time-off', icon: ClipboardList, tutorial: 'sidebar-time-off', count: 'timeOff', title: 'Time off requests' },
  ] },
  { title: 'Team', items: [
    { label: 'People', href: '/manager/employees', icon: Users, tutorial: 'sidebar-employees' },
    { label: 'Team availability', href: '/manager/availability', icon: CalendarCheck, tutorial: 'sidebar-availability' },
    { label: 'Job roles', href: '/manager/worker-types', icon: Tag, tutorial: 'sidebar-worker-types' },
    { label: 'Time clock', href: '/manager/time-clock', icon: Timer, tutorial: 'sidebar-time-clock' },
    { label: 'Messages', href: '/manager/messages', icon: MessageCircle, tutorial: 'sidebar-messages', count: 'messages' },
    { label: 'News', href: '/manager/news', icon: Newspaper, tutorial: 'sidebar-news' },
    { label: 'Reports', href: '/manager/reports', icon: BarChart3, tutorial: 'sidebar-reports', title: 'Reports and analytics' },
  ] },
  { title: 'Settings', items: [
    { label: 'Scheduling rules', href: '/manager/rules', icon: Scale, tutorial: 'sidebar-rules' },
    { label: 'Privilege levels', href: '/manager/roles', icon: ShieldCheck, tutorial: 'sidebar-roles' },
    { label: 'Activity log', href: '/manager/activity', icon: History, tutorial: 'sidebar-activity' },
    { label: 'Subscription', href: '/manager/subscription', icon: CreditCard, tutorial: 'sidebar-subscription' },
  ] },
]

export const managerTabs: PortalTab[] = [
  { label: 'Today', href: '/manager/dashboard', icon: LayoutDashboard },
  { label: 'Schedule', href: '/manager/schedule', icon: Calendar },
  { label: 'Approvals', href: '/manager/shift-swaps', icon: ClipboardCheck, count: 'approvals' },
  { label: 'Team', href: '/manager/employees', icon: Users },
  { label: 'Messages', href: '/manager/messages', icon: MessageCircle, count: 'messages' },
]

export const workerNav: PortalNavGroup[] = [
  { items: [
    { label: 'Home', href: '/worker/dashboard', icon: Home, tutorial: 'sidebar-dashboard' },
    { label: 'My schedule', href: '/worker/schedule', icon: Calendar, tutorial: 'sidebar-schedule' },
    { label: 'My availability', href: '/worker/availability', icon: Clock, tutorial: 'sidebar-availability' },
    { label: 'Open shifts', href: '/worker/open-shifts', icon: ClipboardCheck, tutorial: 'sidebar-open-shifts' },
    { label: 'Time off', href: '/worker/time-off', icon: ClipboardList, tutorial: 'sidebar-time-off' },
    { label: 'Shift swaps', href: '/worker/swaps', icon: ArrowLeftRight, tutorial: 'sidebar-swaps' },
    { label: 'Time clock', href: '/worker/time-clock', icon: Timer, tutorial: 'sidebar-time-clock' },
    { label: 'News', href: '/worker/news', icon: Newspaper, tutorial: 'sidebar-news' },
    { label: 'Messages', href: '/worker/messages', icon: MessageCircle, tutorial: 'sidebar-messages', count: 'messages' },
  ] },
]

/** Phones: workers get the TabBar instead of a drawer. "Me" lists the remaining pages. */
export const workerTabs: PortalTab[] = [
  { label: 'Home', href: '/worker/dashboard', icon: Home },
  { label: 'Schedule', href: '/worker/schedule', icon: Calendar },
  { label: 'Requests', href: '/worker/swaps', icon: ArrowLeftRight },
  { label: 'Messages', href: '/worker/messages', icon: MessageCircle, count: 'messages' },
  { label: 'Me', href: '/worker/profile', icon: User },
]

export const adminNav: PortalNavGroup[] = [
  { items: [
    { label: 'Dashboard', href: '/admin/dashboard', icon: LayoutDashboard, tutorial: 'sidebar-dashboard', title: 'Admin dashboard' },
    { label: 'Organizations', href: '/admin/organizations', icon: Building2, tutorial: 'sidebar-organizations' },
    { label: 'User search', href: '/admin/users', icon: Search, tutorial: 'sidebar-users' },
    { label: 'Admins', href: '/admin/admins', icon: ShieldCheck, tutorial: 'sidebar-admins' },
    { label: 'Announcements', href: '/admin/announcements', icon: Megaphone, tutorial: 'sidebar-announcements' },
    { label: 'Audit logs', href: '/admin/audit', icon: FileText, tutorial: 'sidebar-audit' },
  ] },
]

/** Pages reached from the account menu rather than the sidebar. */
export const EXTRA_TITLES: Record<string, string> = {
  profile: 'My profile',
  messages: 'Messages',
}
