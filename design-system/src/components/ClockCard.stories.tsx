import type { Meta, StoryObj } from '@storybook/react'
import { ClockCard } from './ClockCard'

const meta = {
  title: 'Components/ClockCard',
  component: ClockCard,
  tags: ['autodocs'],
  args: { state: 'before', now: '8:54 AM', stateLabel: 'Starts in 6 min', shift: 'Grill · 9:00 AM – 5:00 PM', roleColor: 'amber', location: 'Main St', onClock: () => {} },
  decorators: [(S) => <div className="w-[350px]"><S /></div>],
} satisfies Meta<typeof ClockCard>
export default meta
type Story = StoryObj<typeof meta>

export const BeforeShift: Story = {}
export const ClockedIn: Story = { args: { state: 'clocked_in', now: '11:08 AM', stateLabel: 'Clocked in · 2 h 14 m' } }
export const Flagged: Story = { args: { state: 'flagged', now: '9:22 AM', stateLabel: 'Flagged: clocked in late' } }
