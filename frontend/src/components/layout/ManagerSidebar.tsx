import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Calendar,
  Users,
  Tag,
  CalendarCheck,
  CalendarHeart,
  ClipboardList,
  ArrowLeftRight,
  FileText,
  BarChart3,
  History,
  LogOut,
  Zap,
  UserCircle,
  MessageCircle,
  CreditCard,
  Newspaper,
  Timer,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useMessageStore } from '../../store/messageStore'
import { cn } from '../../lib/utils'
import TutorialLauncher from '../tutorial/TutorialLauncher'

const links = [
  { to: '/manager/dashboard', icon: LayoutDashboard, label: 'Dashboard', tutorialId: 'sidebar-dashboard' },
  { to: '/manager/schedule', icon: Calendar, label: 'Schedule Builder', tutorialId: 'sidebar-schedule' },
  { to: '/manager/employees', icon: Users, label: 'Employees', tutorialId: 'sidebar-employees' },
  { to: '/manager/worker-types', icon: Tag, label: 'Worker Types', tutorialId: 'sidebar-worker-types' },
  { to: '/manager/availability', icon: CalendarCheck, label: 'Team Availability', tutorialId: 'sidebar-availability' },
  { to: '/manager/time-off', icon: ClipboardList, label: 'Time Off', tutorialId: 'sidebar-time-off' },
  { to: '/manager/shift-swaps', icon: ArrowLeftRight, label: 'Shift Requests', tutorialId: 'sidebar-shift-swaps' },
  { to: '/manager/templates', icon: FileText, label: 'Shift Templates', tutorialId: 'sidebar-templates' },
  { to: '/manager/holidays', icon: CalendarHeart, label: 'Holidays', tutorialId: 'sidebar-holidays' },
  { to: '/manager/news', icon: Newspaper, label: 'News Feed', tutorialId: 'sidebar-news' },
  { to: '/manager/reports', icon: BarChart3, label: 'Reports', tutorialId: 'sidebar-reports' },
  { to: '/manager/activity', icon: History, label: 'Activity Log', tutorialId: 'sidebar-activity' },
  { to: '/manager/time-clock', icon: Timer, label: 'Time Clock', tutorialId: 'sidebar-time-clock' },
  { to: '/manager/roles', icon: ShieldCheck, label: 'Privilege Levels', tutorialId: 'sidebar-roles' },
  { to: '/manager/messages', icon: MessageCircle, label: 'Messages', tutorialId: 'sidebar-messages', badge: true },
  { to: '/manager/subscription', icon: CreditCard, label: 'Subscription', tutorialId: 'sidebar-subscription' },
]

interface ManagerSidebarProps {
  isOpen?: boolean
  onClose?: () => void
}

export default function ManagerSidebar({ isOpen, onClose }: ManagerSidebarProps) {
  const { logout, user } = useAuthStore()
  const { unreadCount } = useMessageStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const handleNavClick = () => {
    onClose?.()
  }

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onClose} />
      )}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col w-64 bg-slate-900 text-white transition-transform duration-200 ease-in-out lg:static lg:translate-x-0',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        data-tutorial="sidebar"
      >
        {/* Logo */}
        <div className="flex items-center gap-2 px-6 py-5 border-b border-slate-700">
          <div className="flex items-center justify-center w-8 h-8 bg-brand-600 rounded-lg">
            <Zap size={18} className="text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight">Shiftkiq</span>
          <span className="text-xs text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">{user?.role === 'owner' ? 'Owner' : 'Mgr'}</span>
          <button onClick={onClose} className="ml-auto lg:hidden p-1 text-slate-400 hover:text-white rounded">
            <X size={18} />
          </button>
        </div>

        {/* User info */}
        <div className="px-4 py-4 border-b border-slate-700">
          <NavLink to="/manager/profile" onClick={handleNavClick} className="block hover:opacity-80 transition-opacity">
            <p className="text-sm font-semibold text-white truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          </NavLink>
        </div>

        {/* Navigation */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {links.map(({ to, icon: Icon, label, tutorialId, badge }) => (
            <NavLink
              key={to}
              to={to}
              data-tutorial={tutorialId}
              onClick={handleNavClick}
              className={({ isActive }) =>
                cn('sidebar-link', isActive && 'active')
              }
            >
              <Icon size={18} />
              {label}
              {badge && unreadCount > 0 && (
                <span className="ml-auto flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Logout */}
        <div className="px-3 py-4 border-t border-slate-700 space-y-1">
          <TutorialLauncher />
          <NavLink to="/manager/profile" onClick={handleNavClick} className={({ isActive }) => cn('sidebar-link', isActive && 'active')}>
            <UserCircle size={18} />
            My Profile
          </NavLink>
          <button onClick={handleLogout} className="sidebar-link w-full">
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  )
}
