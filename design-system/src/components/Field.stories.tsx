import type { Meta, StoryObj } from '@storybook/react'
import { TextField } from './Field'

const meta = {
  title: 'Components/TextField',
  component: TextField,
  tags: ['autodocs'],
  args: { label: 'Email', placeholder: 'you@example.com', hint: 'We send schedule updates here.' },
  decorators: [(S) => <div className="max-w-sm"><S /></div>],
} satisfies Meta<typeof TextField>
export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {}
export const Numeric: Story = { args: { label: 'Max hours per week', defaultValue: '44', hint: 'Overtime starts after 44 h in Ontario.', className: 'tabular', placeholder: undefined } }
export const WithError: Story = { args: { label: 'Hourly rate', defaultValue: '16.50', hint: undefined, error: 'Below minimum wage ($17.95/h from Oct 1, 2026).', placeholder: undefined } }
export const Optional: Story = { args: { label: 'Note for Dev', optional: true, hint: undefined, placeholder: 'e.g. Family thing, thank you!' } }
