import type { Meta, StoryObj } from '@storybook/react'
import { ActivityFeed } from './ActivityFeed'
import { Card, CardHeader } from './Card'
import { activity } from '../data/demo'

const meta = { title: 'Components/ActivityFeed', component: ActivityFeed, tags: ['autodocs'], args: { items: activity } } satisfies Meta<typeof ActivityFeed>
export default meta
type Story = StoryObj<typeof meta>

export const HandledForYou: Story = {
  render: (args) => <Card className="max-w-sm"><CardHeader title="Handled for you" /><ActivityFeed {...args} className="px-5 pb-4 pt-2" /></Card>,
}
