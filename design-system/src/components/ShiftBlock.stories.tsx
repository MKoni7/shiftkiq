import type { Meta, StoryObj } from '@storybook/react'
import { ShiftBlock } from './ShiftBlock'

const meta = {
  title: 'Components/ShiftBlock',
  component: ShiftBlock,
  tags: ['autodocs'],
  args: { time: '9–5', who: 'Sarah L.', roleColor: 'amber', state: 'assigned' },
  decorators: [(S) => <div className="w-40"><S /></div>],
} satisfies Meta<typeof ShiftBlock>
export default meta
type Story = StoryObj<typeof meta>

export const Assigned: Story = {}
export const Open: Story = { args: { who: undefined, state: 'open', time: '5–11', tag: 'Open' } }
export const Proposed: Story = { args: { state: 'proposed', who: 'Marcus P.', time: '11–7', tag: 'New' } }
export const CalledOut: Story = { args: { state: 'callout', who: 'Jordan called out', time: '7–3' } }
