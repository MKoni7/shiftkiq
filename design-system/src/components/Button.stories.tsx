import type { Meta, StoryObj } from '@storybook/react'
import { ChevronLeft, ChevronRight, Copy, LogIn, MoreHorizontal, Sparkles, Trash2 } from 'lucide-react'
import { Button } from './Button'

const meta = {
  title: 'Components/Button',
  component: Button,
  tags: ['autodocs'],
  args: { children: 'Build schedule', variant: 'primary', size: 'md' },
  argTypes: { icon: { control: false } },
} satisfies Meta<typeof Button>
export default meta
type Story = StoryObj<typeof meta>

export const Primary: Story = { args: { icon: Sparkles } }
export const Secondary: Story = { args: { variant: 'secondary', icon: Copy, children: 'Copy last week' } }
export const Ghost: Story = { args: { variant: 'ghost', icon: MoreHorizontal, children: 'More' } }
export const Danger: Story = { args: { variant: 'danger', icon: Trash2, children: 'Delete all shifts' } }
export const Loading: Story = { args: { loading: true, children: 'Publishing…' } }
export const Large: Story = { args: { size: 'lg', icon: LogIn, children: 'Clock in' } }

/** A toolbar as used on the schedule: one primary, everything else quieter. */
export const Toolbar: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="secondary" size="sm" iconOnly icon={ChevronLeft} aria-label="Previous week" />
      <Button variant="secondary" size="sm">This week</Button>
      <Button variant="secondary" size="sm" iconOnly icon={ChevronRight} aria-label="Next week" />
      <span className="w-6" />
      <Button variant="ghost" size="sm" icon={MoreHorizontal}>More</Button>
      <Button variant="secondary" size="sm" icon={Copy}>Copy last week</Button>
      <Button size="sm" icon={Sparkles}>Build schedule</Button>
    </div>
  ),
}
