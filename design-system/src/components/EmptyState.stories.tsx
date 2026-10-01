import type { Meta, StoryObj } from '@storybook/react'
import { Calendar, Sparkles } from 'lucide-react'
import { Button } from './Button'
import { Card } from './Card'
import { EmptyState } from './EmptyState'

const meta = {
  title: 'Components/EmptyState',
  component: EmptyState,
  tags: ['autodocs'],
  args: {
    icon: Calendar,
    title: 'No shifts this week yet',
    children: 'Build the week from your templates, staff availability and labour rules. You can review every shift before workers see it.',
    action: <Button icon={Sparkles}>Build schedule</Button>,
  },
  argTypes: { icon: { control: false }, action: { control: false } },
  decorators: [(S) => <Card><S /></Card>],
} satisfies Meta<typeof EmptyState>
export default meta
type Story = StoryObj<typeof meta>

export const EmptyWeek: Story = {}
