import type { Meta, StoryObj } from '@storybook/react'
import { Callout } from './Callout'

const meta = {
  title: 'Components/Callout',
  component: Callout,
  tags: ['autodocs'],
  args: {
    tone: 'warning',
    title: '2 shifts left open',
    children: 'Sat 5:00 PM Grill: all 3 Grill staff are unavailable — 2 not available then, 1 already working at that time.',
  },
} satisfies Meta<typeof Callout>
export default meta
type Story = StoryObj<typeof meta>

export const UnfilledReason: Story = {}
export const Announcement: Story = { args: { tone: 'info', title: 'Minimum wage changes Oct 1', children: '$17.95/h from October 1, 2026. Two employees are paid less.', onDismiss: () => {} } }
export const MustFix: Story = { args: { tone: 'danger', title: 'Must fix before publishing', children: 'Jordan has less than 8 hours between Thursday close and Friday open.' } }
export const AllGood: Story = { args: { tone: 'success', title: 'Everything this week follows the rules', children: undefined } }
