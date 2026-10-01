import type { Meta, StoryObj } from '@storybook/react'
import { HoursList } from './HoursList'
import { fairness } from '../data/demo'

const meta = {
  title: 'Components/HoursList',
  component: HoursList,
  tags: ['autodocs'],
  args: { rows: [...fairness, { name: 'Kai W.', scheduled: 46, target: 40 }] },
  decorators: [(S) => <div className="w-[280px]"><S /></div>],
} satisfies Meta<typeof HoursList>
export default meta
type Story = StoryObj<typeof meta>

export const Fairness: Story = {}
