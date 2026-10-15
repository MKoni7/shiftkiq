import PortalLayout from './PortalLayout'
import { managerNav, managerTabs } from './nav'
import { useAuthStore } from '../../store/authStore'

/** Managers and owners: sidebar on desktop; drawer plus TabBar on phones. */
export default function ManagerLayout() {
  const role = useAuthStore((s) => s.user?.role)
  return <PortalLayout nav={managerNav} tabs={managerTabs} base="/manager" tag={role === 'owner' ? 'Owner' : 'Manager'} />
}
