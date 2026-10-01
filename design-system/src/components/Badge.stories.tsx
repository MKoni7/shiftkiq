import type { Meta, StoryObj } from '@storybook/react'
import { Badge, StatusBadge } from './Badge'

const meta = {
  title: 'Components/Badge',
  component: Badge,
  tags: ['autodocs'],
  args: { children: 'Open', tone: 'warning' },
} satisfies Meta<typeof Badge>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}

/** Every API status through StatusBadge (toneForStatus + statusLabel). */
export const AllStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2">
      {['open', 'assigned', 'pending', 'pending_approval', 'approved', 'denied', 'draft', 'published', 'cancelled', 'completed', 'clocked_in', 'flagged', 'proposed'].map((s) => (
        <StatusBadge key={s} status={s} />
      ))}
    </div>
  ),
}
export const Count: Story = { args: { children: '2 open', dot: false } }
