import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import ManagerSidebar from './ManagerSidebar'
import TopBar from './TopBar'

const TITLES: Record<string, string> = {
  '/manager/dashboard': 'Dashboard',
  '/manager/schedule': 'Schedule Builder',
  '/manager/algorithm': 'AI Scheduler',
  '/manager/employees': 'Employees',
  '/manager/worker-types': 'Worker Types',
  '/manager/time-off': 'Time Off Requests',
  '/manager/shift-swaps': 'Shift Requests',
  '/manager/templates': 'Shift Templates',
  '/manager/holidays': 'Holidays',
  '/manager/reports': 'Reports & Analytics',
  '/manager/profile': 'My Profile',
}

export default function ManagerLayout() {
  const { pathname } = useLocation()
  const title = TITLES[pathname] ?? 'Manager Portal'
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden">
      <ManagerSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <TopBar title={title} onToggleSidebar={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
