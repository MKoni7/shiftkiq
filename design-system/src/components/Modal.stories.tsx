import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { Button } from './Button'
import { Modal } from './Modal'

const meta = {
  title: 'Components/Modal',
  component: Modal,
  tags: ['autodocs'],
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    onClose: () => {},
    title: 'Rebuild a published week?',
    children: 'Workers have already seen this schedule. Shifts with swaps, clock-ins or hand edits stay as they are; the rest is rebuilt and everyone affected is notified.',
  },
} satisfies Meta<typeof Modal>
export default meta
type Story = StoryObj<typeof meta>

export const Confirm: Story = {
  render: function Render(args) {
    const [open, setOpen] = useState(true)
    return (
      <div className="p-6">
        <Button onClick={() => setOpen(true)}>Open modal</Button>
        <Modal {...args} open={open} onClose={() => setOpen(false)}
          footer={<><Button variant="secondary" onClick={() => setOpen(false)}>Keep current</Button><Button onClick={() => setOpen(false)}>Rebuild week</Button></>} />
      </div>
    )
  },
}
