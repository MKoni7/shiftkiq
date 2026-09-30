import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Calendar,
  Clock,
  ClipboardCheck,
  ArrowLeftRight,
  Newspaper,
  LogOut,
  Zap,
  UserCircle,
  MessageCircle,
  Timer,
  X,
} from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { useMessageStore } from '../../store/messageStore'
import { cn } from '../../lib/utils'
import TutorialLauncher from '../tutorial/TutorialLauncher'

const links = [
  { to: '/worker/dashboard', icon: LayoutDashboard, label: 'Dashboard', tutorialId: 'sidebar-dashboard' },
  { to: '/worker/schedule', icon: Calendar, label: 'My Schedule', tutorialId: 'sidebar-schedule' },
  { to: '/worker/availability', icon: Clock, label: 'My Availability', tutorialId: 'sidebar-availability' },
  { to: '/worker/open-shifts', icon: ClipboardCheck, label: 'Open Shifts', tutorialId: 'sidebar-open-shifts' },
  { to: '/worker/time-off', icon: ClipboardCheck, label: 'Time Off', tutorialId: 'sidebar-time-off' },
  { to: '/worker/swaps', icon: ArrowLeftRight, label: 'Shift Swaps', tutorialId: 'sidebar-swaps' },
  { to: '/worker/time-clock', icon: Timer, label: 'Time Clock', tutorialId: 'sidebar-time-clock' },
  { to: '/worker/news', icon: Newspaper, label: 'News Feed', tutorialId: 'sidebar-news' },
  { to: '/worker/messages', icon: MessageCircle, label: 'Messages', tutorialId: 'sidebar-messages', badge: true },
]

interface WorkerSidebarProps {
  isOpen?: boolean
  onClose?: () => void
}

export default function WorkerSidebar({ isOpen, onClose }: WorkerSidebarProps) {
  const { logout, user } = useAuthStore()
  const { unreadCount } = useMessageStore()
  const navigate = useNavigate()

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
        <div className="flex items-center gap-2 px-6 py-5 border-b border-slate-700">
          <div className="flex items-center justify-center w-8 h-8 bg-brand-600 rounded-lg">
            <Zap size={18} className="text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight">Shiftkiq</span>
          <span className="text-xs text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">Worker</span>
          <button onClick={onClose} className="ml-auto lg:hidden p-1 text-slate-400 hover:text-white rounded">
            <X size={18} />
          </button>
        </div>

        <div className="px-4 py-4 border-b border-slate-700">
          <NavLink to="/worker/profile" onClick={handleNavClick} className="block hover:opacity-80 transition-opacity">
            <p className="text-sm font-semibold text-white truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.worker_type_name ?? user?.role}</p>
          </NavLink>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {links.map(({ to, icon: Icon, label, tutorialId, badge }) => (
            <NavLink
              key={to}
              to={to}
              data-tutorial={tutorialId}
              onClick={handleNavClick}
              className={({ isActive }) => cn('sidebar-link', isActive && 'active')}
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

        <div className="px-3 py-4 border-t border-slate-700 space-y-1">
          <TutorialLauncher />
          <NavLink to="/worker/profile" onClick={handleNavClick} className={({ isActive }) => cn('sidebar-link', isActive && 'active')}>
            <UserCircle size={18} />
            My Profile
          </NavLink>
          <button onClick={() => { logout(); navigate('/login') }} className="sidebar-link w-full">
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  )
}
