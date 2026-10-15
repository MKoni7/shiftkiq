import type { TutorialStep } from '../../store/tutorialStore'

export const managerSteps: TutorialStep[] = [
  {
    target: '[data-tutorial="sidebar"]',
    title: 'Navigation Sidebar',
    content: 'This is your main navigation. Access all management tools from here — scheduling, employees, time-off requests, and more.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-dashboard"]',
    title: 'Dashboard',
    content: 'Your overview hub. See today\'s shifts, pending requests, and quick stats at a glance.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-schedule"]',
    title: 'Schedule Builder',
    content: 'Press "Build schedule" to fill the week from your templates and everyone\'s availability, or "Ask to change" to edit it in plain words. Then publish.',
    placement: 'right',
    route: '/manager/schedule',
  },
  {
    target: '[data-tutorial="sidebar-availability"]',
    title: 'Team Availability',
    content: 'See who has set their availability and whose runs out soon. Staff update it themselves — you only hear about it if a change leaves a shift short.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-employees"]',
    title: 'Employees',
    content: 'Manage your team — view profiles, set worker types, adjust hours, and invite new employees.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-worker-types"]',
    title: 'Worker Types',
    content: 'Define roles like "Barista", "Kitchen", "Server". Workers are assigned types which determine which shifts they can work.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-time-off"]',
    title: 'Time Off',
    content: 'Review and approve/deny time-off requests from your employees.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-shift-swaps"]',
    title: 'Shift Requests',
    content: 'Manage shift swap requests between workers and handle shift drops.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-templates"]',
    title: 'Shift Templates',
    content: 'Create reusable shift templates to speed up schedule building. Define standard shifts once, use them every week.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-reports"]',
    title: 'Reports',
    content: 'View analytics on labor costs, schedule coverage, and employee hours.',
    placement: 'right',
  },
  {
    target: 'header button[aria-label^="Notifications"]',
    title: 'Notifications',
    content: 'Stay updated with real-time notifications for new requests, schedule changes, and more.',
    placement: 'bottom',
  },
]

export const workerSteps: TutorialStep[] = [
  {
    target: '[data-tutorial="sidebar"]',
    title: 'Navigation Sidebar',
    content: 'Your personal hub for everything schedule-related. Navigate between your schedule, availability, shifts, and more.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-dashboard"]',
    title: 'Dashboard',
    content: 'See your upcoming shifts, recent notifications, and a quick overview of your week.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-schedule"]',
    title: 'My Schedule',
    content: 'View your assigned shifts week by week. See shift times, locations, and add handover notes.',
    placement: 'right',
    route: '/worker/schedule',
  },
  {
    target: '[data-tutorial="sidebar-availability"]',
    title: 'My Availability',
    content: 'Set your weekly availability so managers know when you can work. Update it anytime.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-open-shifts"]',
    title: 'Open Shifts',
    content: 'Browse and bid on unassigned shifts. First come, first served — or bid-based depending on your org settings.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-time-off"]',
    title: 'Time Off',
    content: 'Request time off for vacation, sick days, or personal reasons. Track the status of your requests here.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-swaps"]',
    title: 'Shift Swaps',
    content: 'Swap shifts with coworkers or request to drop a shift. Your manager will review and approve.',
    placement: 'right',
  },
  {
    target: 'header button[aria-label^="Notifications"]',
    title: 'Notifications',
    content: 'Get notified when your schedule is published, shifts are swapped, or time-off is approved.',
    placement: 'bottom',
  },
]

export const adminSteps: TutorialStep[] = [
  {
    target: '[data-tutorial="sidebar"]',
    title: 'Admin Navigation',
    content: 'Manage the entire platform from here — organizations, admin accounts, and system-wide settings.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-dashboard"]',
    title: 'Admin Dashboard',
    content: 'Platform overview with stats on organizations, users, and system health.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-organizations"]',
    title: 'Organizations',
    content: 'View and manage all organizations on the platform. Create new ones or drill into details.',
    placement: 'right',
  },
  {
    target: '[data-tutorial="sidebar-admins"]',
    title: 'Admins',
    content: 'Manage admin accounts — add new platform administrators or modify existing ones.',
    placement: 'right',
  },
  {
    target: 'header button[aria-label^="Notifications"]',
    title: 'Notifications',
    content: 'System-wide notifications and alerts appear here.',
    placement: 'bottom',
  },
]

export function getStepsForRole(role: string): TutorialStep[] {
  switch (role) {
    case 'manager':
    case 'owner':
      return managerSteps
    case 'worker':
      return workerSteps
    case 'admin':
      return adminSteps
    default:
      return []
  }
}
