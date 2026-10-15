import PortalLayout from './PortalLayout'
import { adminNav } from './nav'

/** Platform admins: sidebar on desktop, drawer on phones. */
export default function AdminLayout() {
  return <PortalLayout nav={adminNav} base="/admin" tag="Admin" />
}
