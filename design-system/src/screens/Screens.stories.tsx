import type { Meta, StoryObj } from '@storybook/react'
import type { ReactNode } from 'react'
import { ManagerToday } from './ManagerToday'
import { ScheduleBuilder } from './ScheduleBuilder'
import { ReviewWeek } from './ReviewWeek'
import { WorkerHome } from './WorkerHome'
import { WorkerSwap } from './WorkerSwap'
import { ManagerApprovals } from './ManagerApprovals'

/**
 * The key screens, composed only from the components. These are the implementation targets:
 * each story's docs say which route it replaces and which API calls feed it (see IMPLEMENTATION.md).
 */
const meta: Meta = {
  title: 'Screens',
  parameters: { layout: 'fullscreen' },
}
export default meta
type Story = StoryObj

const Phone = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen items-start justify-center bg-surface-subtle p-6">
    <div className="h-[844px] w-[390px] overflow-hidden rounded-[28px] border border-border shadow-lg">{children}</div>
  </div>
)

/** Replaces /manager/dashboard (ManagerDashboard.tsx). */
export const ManagerTodayDesktop: Story = { name: 'Manager · Today', render: () => <ManagerToday />, parameters: { viewport: { defaultViewport: 'desktop' } } }
/** Replaces /manager/schedule (ScheduleBuilder.tsx), published week. */
export const ScheduleBuilderDesktop: Story = { name: 'Manager · Schedule builder', render: () => <ScheduleBuilder /> }
/** /manager/schedule?view=person: one row per person (PersonSchedule). Sorted by name until the Sort menu lands. */
export const ScheduleByPersonDesktop: Story = { name: 'Manager · Schedule by person', render: () => <ScheduleBuilder view="person" /> }
/** Same screen with the "Ask to change" preview open. */
export const ScheduleBuilderAsk: Story = { name: 'Manager · Schedule builder · Ask to change', render: () => <ScheduleBuilder withPreview /> }
/** /manager/schedule after Build schedule (algorithmApi.run) — draft review before publish. */
export const ReviewWeekDesktop: Story = { name: 'Manager · Review a built week', render: () => <ReviewWeek /> }
/** Replaces /worker/dashboard on phones. */
export const WorkerHomePhone: Story = { name: 'Worker · Home (phone)', render: () => <Phone><WorkerHome /></Phone> }
/** Replaces /worker/swaps for one shift. */
export const WorkerSwapPhone: Story = { name: 'Worker · Change a shift (phone)', render: () => <Phone><WorkerSwap /></Phone> }
/** Manager approvals on the phone (swaps, time off, open shifts in one list). */
export const ManagerApprovalsPhone: Story = { name: 'Manager · Approvals (phone)', render: () => <Phone><ManagerApprovals /></Phone> }
