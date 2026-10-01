import type { Meta, StoryObj } from '@storybook/react'
import { Calendar, ClipboardList, TrendingUp } from 'lucide-react'
import { StatCard } from './StatCard'

const meta = {
  title: 'Components/StatCard',
  component: StatCard,
  tags: ['autodocs'],
  args: { icon: Calendar, label: 'Shifts this week', value: 49, delta: '44 filled · 5 open' },
  argTypes: { icon: { control: false } },
  decorators: [(S) => <div className="max-w-xs"><S /></div>],
} satisfies Meta<typeof StatCard>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Warning: Story = { args: { icon: ClipboardList, tone: 'warning', label: 'Need your decision', value: 3, delta: '1 time off · 1 open · 1 swap' } }
export const Row: Story = {
  render: () => (
    <div className="grid max-w-4xl grid-cols-3 gap-4">
      <StatCard icon={Calendar} label="Shifts this week" value={49} delta="44 filled · 5 open" />
      <StatCard icon={ClipboardList} tone="warning" label="Requests waiting" value={3} delta="2 swaps · 1 time off" />
      <StatCard icon={TrendingUp} tone="success" label="Hours vs budget" value="362 h" delta="of 380 h budgeted" />
    </div>
  ),
  decorators: [],
}
