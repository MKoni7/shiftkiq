import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { SegmentedControl } from './SegmentedControl'
import { strategies } from '../data/demo'

const meta = { title: 'Components/SegmentedControl', component: SegmentedControl, tags: ['autodocs'] } satisfies Meta<typeof SegmentedControl>
export default meta
type Story = StoryObj<typeof meta>

export const BuildStrategy: Story = {
  args: { label: 'How to build', options: [...strategies], value: 'fair_hours', onChange: () => {} },
  render: function Render(args) {
    const [v, setV] = useState(args.value)
    return <SegmentedControl {...args} value={v} onChange={setV} />
  },
}
export const MobileBlock: Story = {
  args: { label: 'What do you want to do', size: 'md', block: true, value: 'give', onChange: () => {}, options: [{ value: 'swap', label: 'Swap it' }, { value: 'give', label: 'Give it away' }, { value: 'callout', label: 'Call out' }] },
  decorators: [(S) => <div className="w-[350px]"><S /></div>],
  render: function Render(args) {
    const [v, setV] = useState(args.value)
    return <SegmentedControl {...args} value={v} onChange={setV} />
  },
}
