import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import WorkerSidebar from './WorkerSidebar'
import TopBar from './TopBar'

const TITLES: Record<string, string> = {
  '/worker/dashboard': 'Dashboard',
  '/worker/schedule': 'My Schedule',
  '/worker/availability': 'My Availability',
  '/worker/open-shifts': 'Open Shifts',
  '/worker/time-off': 'Time Off',
  '/worker/swaps': 'Shift Swaps',
  '/worker/profile': 'My Profile',
}

export default function WorkerLayout() {
  const { pathname } = useLocation()
  const title = TITLES[pathname] ?? 'Worker Portal'
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen overflow-hidden">
      <WorkerSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex flex-col flex-1 overflow-hidden min-w-0">
        <TopBar title={title} onToggleSidebar={() => setSidebarOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
