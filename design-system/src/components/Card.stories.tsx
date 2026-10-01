import type { Meta, StoryObj } from '@storybook/react'
import { Badge } from './Badge'
import { Card, CardBody, CardHeader } from './Card'
import { PersonChip } from './Person'

const meta = { title: 'Components/Card', component: Card, tags: ['autodocs'] } satisfies Meta<typeof Card>
export default meta
type Story = StoryObj<typeof meta>

export const TodaysShifts: Story = {
  render: () => (
    <Card className="max-w-lg">
      <CardHeader title="Today's shifts" actions={<Badge tone="warning">2 open</Badge>} />
      <CardBody className="flex flex-col gap-3">
        <div className="flex items-center gap-3"><PersonChip name="Sarah Lee" meta="Grill · 9:00 AM – 5:00 PM" className="flex-1" /><Badge tone="success">Clocked in</Badge></div>
        <div className="flex items-center gap-3"><PersonChip name="Marcus Patel" meta="Cashier · 11:00 AM – 7:00 PM" className="flex-1" /><Badge>Starts in 2 h</Badge></div>
      </CardBody>
    </Card>
  ),
}
