import type { Meta, StoryObj } from '@storybook/react'
import { AlertTriangle, Check } from 'lucide-react'
import { Button } from './Button'
import { Card } from './Card'
import { DecisionItem } from './Decision'

const meta = {
  title: 'Components/DecisionItem',
  component: DecisionItem,
  tags: ['autodocs'],
  args: {
    title: 'Priya Shah asks for Saturday off',
    kind: 'Time off',
    person: 'Priya Shah',
    children: 'Sat, Oct 10 · her Grill shift 10:00 AM – 6:00 PM. Dev Rao can cover it with no overtime, and every rule still passes.',
    actions: <><Button size="sm" icon={Check}>Approve and give shift to Dev</Button><Button size="sm" variant="ghost">Decline</Button></>,
  },
  argTypes: { icon: { control: false }, actions: { control: false } },
} satisfies Meta<typeof DecisionItem>
export default meta
type Story = StoryObj<typeof meta>

export const TimeOffRow: Story = { decorators: [(S) => <Card className="max-w-2xl"><S /></Card>] }
export const OpenShiftRow: Story = {
  args: {
    title: 'Sat 5:00 – 11:00 PM Grill is still open', kind: 'Open shift', kindTone: 'warning', person: undefined, icon: AlertTriangle, iconTone: 'warning',
    children: 'All 3 Grill staff are unavailable. Marcus Patel is cross-trained on Grill and free after 5 PM, with no overtime.',
    actions: <><Button size="sm">Offer to Marcus</Button><Button size="sm" variant="secondary">Post to everyone eligible</Button></>,
  },
  decorators: [(S) => <Card className="max-w-2xl"><S /></Card>],
}
export const MobileCard: Story = {
  args: { variant: 'card', meta: '2 h ago', title: 'Priya Shah · Sat, Oct 10', children: 'Dev Rao can take her Grill shift, 10 AM – 6 PM. No overtime, all rules pass.', actions: <><Button variant="secondary">Decline</Button><Button>Approve + Dev</Button></> },
  decorators: [(S) => <div className="w-[350px]"><S /></div>],
}
