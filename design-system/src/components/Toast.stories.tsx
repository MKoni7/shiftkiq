import type { Meta, StoryObj } from '@storybook/react'
import { Sparkles } from 'lucide-react'
import { Toast } from './Toast'

const meta = { title: 'Components/Toast', component: Toast, tags: ['autodocs'], args: { message: '2 shifts updated', action: { label: 'Undo', onClick: () => {} } }, argTypes: { icon: { control: false } } } satisfies Meta<typeof Toast>
export default meta
type Story = StoryObj<typeof meta>

export const WithUndo: Story = {}
export const ScheduleBuilt: Story = { args: { message: 'Schedule built · 45 of 49 shifts filled', icon: Sparkles, action: undefined } }
