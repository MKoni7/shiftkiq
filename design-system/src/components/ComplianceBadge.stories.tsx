import type { Meta, StoryObj } from '@storybook/react'
import { ComplianceBadge } from './ComplianceBadge'

const meta = { title: 'Components/ComplianceBadge', component: ComplianceBadge, tags: ['autodocs'], args: { issues: 0, notes: 2 } } satisfies Meta<typeof ComplianceBadge>
export default meta
type Story = StoryObj<typeof meta>

export const RulesOk: Story = {}
export const Issues: Story = { args: { issues: 3 } }
