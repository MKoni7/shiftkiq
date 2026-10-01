import type { Meta, StoryObj } from '@storybook/react'
import { Sidebar, TabBar, TopBar } from './Navigation'
import { Badge } from './Badge'
import { ComplianceBadge } from './ComplianceBadge'
import { managerNav, workerTabs } from '../screens/nav'

const meta = { title: 'Components/Navigation', component: Sidebar, tags: ['autodocs'], args: { groups: managerNav('schedule'), tag: 'Main St' } } satisfies Meta<typeof Sidebar>
export default meta
type Story = StoryObj<typeof meta>

export const ManagerSidebar: Story = { decorators: [(S) => <div className="h-[560px] overflow-hidden rounded-lg border border-border"><S /></div>] }
export const ScheduleTopBar: Story = {
  render: () => (
    <TopBar title="Week of Oct 5" status={<><Badge tone="success">Published</Badge><ComplianceBadge issues={0} notes={2} /></>} messages={5} notifications={12} userName="Maya Reyes" />
  ),
}
export const MobileTabBar: Story = { render: () => <div className="w-[390px]"><TabBar items={workerTabs('home')} /></div> }
