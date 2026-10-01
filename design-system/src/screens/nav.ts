import {
  ArrowLeftRight, Calendar, ClipboardCheck, FileText, Home, LayoutDashboard, MessageCircle, Scale, Timer, User, Users,
} from 'lucide-react'
import type { NavGroup, TabBarItem } from '../components/Navigation'

/** Manager sidebar, grouped as in ManagerSidebar.tsx (trimmed to the main destinations). */
export function managerNav(current: 'today' | 'schedule'): NavGroup[] {
  return [
    { title: 'Schedule', items: [
      { label: 'Today', href: '/manager/dashboard', icon: LayoutDashboard, current: current === 'today' },
      { label: 'Schedule', href: '/manager/schedule', icon: Calendar, current: current === 'schedule' },
      { label: 'Shift templates', href: '/manager/templates', icon: FileText },
    ] },
    { title: 'Requests', items: [{ label: 'Swaps and time off', href: '/manager/shift-swaps', icon: ArrowLeftRight, count: 3 }] },
    { title: 'Team', items: [
      { label: 'People', href: '/manager/employees', icon: Users },
      { label: 'Time clock', href: '/manager/time-clock', icon: Timer },
      { label: 'Messages', href: '/manager/messages', icon: MessageCircle, count: 5 },
    ] },
    { title: 'Settings', items: [{ label: 'Scheduling rules', href: '/manager/rules', icon: Scale }] },
  ]
}

export const workerTabs = (current: string): TabBarItem[] => [
  { label: 'Home', href: '/worker/dashboard', icon: Home, current: current === 'home' },
  { label: 'Schedule', href: '/worker/schedule', icon: Calendar, current: current === 'schedule' },
  { label: 'Requests', href: '/worker/swaps', icon: ArrowLeftRight, current: current === 'requests' },
  { label: 'Messages', href: '/worker/messages', icon: MessageCircle },
  { label: 'Me', href: '/worker/profile', icon: User },
]

export const managerTabs = (current: string): TabBarItem[] => [
  { label: 'Today', href: '/manager/dashboard', icon: LayoutDashboard, current: current === 'today' },
  { label: 'Schedule', href: '/manager/schedule', icon: Calendar },
  { label: 'Approvals', href: '/manager/shift-swaps', icon: ClipboardCheck, current: current === 'approvals', count: 3 },
  { label: 'Team', href: '/manager/employees', icon: Users },
  { label: 'Messages', href: '/manager/messages', icon: MessageCircle },
]
