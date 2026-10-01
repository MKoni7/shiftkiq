import type { Meta, StoryObj } from '@storybook/react'
import { PersonChip, RoleDot } from './Person'

const meta = {
  title: 'Components/PersonChip',
  component: PersonChip,
  tags: ['autodocs'],
  args: { name: 'Marcus Patel', meta: 'Cashier · 32 h this week', roleColor: 'teal', size: 'lg' },
} satisfies Meta<typeof PersonChip>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const NameOnly: Story = { args: { meta: undefined, roleColor: undefined, size: 'md', name: 'Sarah Lee' } }

/** The eight role colours. Managers pick one per job role (worker_type_color). */
export const RolePalette: Story = {
  render: () => (
    <div className="flex flex-wrap gap-4">
      {['indigo', 'teal', 'amber', 'rose', 'sky', 'violet', 'lime', 'orange'].map((c) => (
        <span key={c} className="inline-flex items-center gap-2 text-body"><RoleDot color={c} />{c}</span>
      ))}
    </div>
  ),
}
