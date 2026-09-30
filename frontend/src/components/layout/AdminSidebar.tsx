import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Building2,
  LogOut,
  Shield,
  ShieldCheck,
  UserCircle,
  X,
  FileText,
  Megaphone,
  Search,
} from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { cn } from '../../lib/utils'
import TutorialLauncher from '../tutorial/TutorialLauncher'

const links = [
  { to: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard', tutorialId: 'sidebar-dashboard' },
  { to: '/admin/organizations', icon: Building2, label: 'Organizations', tutorialId: 'sidebar-organizations' },
  { to: '/admin/users', icon: Search, label: 'User Search', tutorialId: 'sidebar-users' },
  { to: '/admin/admins', icon: ShieldCheck, label: 'Admins', tutorialId: 'sidebar-admins' },
  { to: '/admin/announcements', icon: Megaphone, label: 'Announcements', tutorialId: 'sidebar-announcements' },
  { to: '/admin/audit', icon: FileText, label: 'Audit Logs', tutorialId: 'sidebar-audit' },
]

interface AdminSidebarProps {
  isOpen?: boolean
  onClose?: () => void
}

export default function AdminSidebar({ isOpen, onClose }: AdminSidebarProps) {
  const { logout, user } = useAuthStore()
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
        <div className="flex items-center gap-2 px-6 py-5 border-b border-slate-700">
          <div className="flex items-center justify-center w-8 h-8 bg-red-600 rounded-lg">
            <Shield size={18} />
          </div>
          <span className="text-lg font-bold tracking-tight">Shiftkiq Admin</span>
          <button onClick={onClose} className="ml-auto lg:hidden p-1 text-slate-400 hover:text-white rounded">
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {links.map(({ to, icon: Icon, label, tutorialId }) => (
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
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="px-4 py-4 border-t border-slate-700">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center text-sm font-bold uppercase">
              {user?.first_name?.[0]}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{user?.first_name} {user?.last_name}</p>
              <p className="text-xs text-red-400">System Admin</p>
            </div>
          </div>
          <div className="space-y-1">
            <TutorialLauncher />
            <NavLink to="/admin/profile" onClick={handleNavClick} className={({ isActive }) => cn('sidebar-link', isActive && 'active')}>
              <UserCircle size={18} />
              <span>My Profile</span>
            </NavLink>
            <button onClick={handleLogout} className="sidebar-link w-full text-slate-400 hover:text-white">
              <LogOut size={18} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
