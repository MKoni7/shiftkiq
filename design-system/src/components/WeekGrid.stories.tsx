import type { Meta, StoryObj } from '@storybook/react'
import { WeekGrid, WeekGridLegend } from './WeekGrid'
import { nextWeekDays, nextWeekDraft, thisWeek, thisWeekDays } from '../data/demo'

const meta = {
  title: 'Components/WeekGrid',
  component: WeekGrid,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { days: thisWeekDays, roles: thisWeek },
} satisfies Meta<typeof WeekGrid>
export default meta
type Story = StoryObj<typeof meta>

export const PublishedWeek: Story = { render: (args) => <><WeekGrid {...args} /><WeekGridLegend className="mt-3" /></> }
export const DraftWithChanges: Story = { args: { days: nextWeekDays, roles: nextWeekDraft } }
