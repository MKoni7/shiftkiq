import PortalLayout from './PortalLayout'
import { workerNav, workerTabs } from './nav'

/** Workers: sidebar on desktop; the TabBar instead of a drawer on phones. */
export default function WorkerLayout() {
  return <PortalLayout nav={workerNav} tabs={workerTabs} drawer={false} base="/worker" />
}
