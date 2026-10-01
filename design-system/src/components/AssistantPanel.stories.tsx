import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { AssistantPanel, type AssistantPreview } from './AssistantPanel'
import { assistantExamples, assistantPreview } from '../data/demo'

const meta = {
  title: 'Components/AssistantPanel',
  component: AssistantPanel,
  tags: ['autodocs'],
  args: { value: '', onChange: () => {}, onPreview: () => {}, onApply: () => {}, onCancel: () => {}, examples: assistantExamples },
  decorators: [(S) => <div className="max-w-2xl"><S /></div>],
} satisfies Meta<typeof AssistantPanel>
export default meta
type Story = StoryObj<typeof meta>

/** Fully interactive: type or pick an example, Preview, then Apply or Cancel. */
export const Interactive: Story = {
  render: function Render(args) {
    const [value, setValue] = useState('')
    const [preview, setPreview] = useState<AssistantPreview | null>(null)
    return (
      <AssistantPanel {...args} value={value} preview={preview}
        onChange={(v) => { setValue(v); setPreview(null) }}
        onPreview={() => setPreview(assistantPreview)}
        onApply={() => { setPreview(null); setValue('') }}
        onCancel={() => setPreview(null)} />
    )
  },
}
export const WithPreview: Story = { args: { value: 'Give Sarah Friday off and keep the grill covered', preview: assistantPreview } }
export const Compact: Story = { args: { compact: true } }
export const BasicMode: Story = { args: { aiEnabled: false } }
