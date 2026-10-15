import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react'
import { ScheduleCalendar, ScheduleCalendarLegend } from './ScheduleCalendar'
import { calendarNextWeekDraft, calendarThisWeek, weekdayTemplates, weekendTemplates } from '../data/demo'
import { formatRange, validateDayTemplates } from '../lib/templates'

const meta = {
  title: 'Components/ScheduleCalendar',
  component: ScheduleCalendar,
  tags: ['autodocs'],
  parameters: { layout: 'padded' },
  args: { days: calendarThisWeek, now: 8.9, showNames: false },
} satisfies Meta<typeof ScheduleCalendar>
export default meta
type Story = StoryObj<typeof meta>

/** Published week. Hover (or Tab to) an outline to see its template name. */
export const PublishedWeek: Story = {
  render: (args) => (
    <>
      <ScheduleCalendar {...args} />
      <ScheduleCalendarLegend className="mt-3" />
    </>
  ),
}

/** "Show shift names" on — what touch screens use instead of hover. */
export const WithNames: Story = { args: { showNames: true } }

/** A built draft: changes from last week are dashed indigo, open spots dashed amber. */
export const DraftWithChanges: Story = {
  args: { days: calendarNextWeekDraft, now: undefined },
  render: (args) => (
    <>
      <ScheduleCalendar {...args} />
      <ScheduleCalendarLegend review className="mt-3" />
    </>
  ),
}

/** The no-overlap rule the Shift templates form must enforce (validateDayTemplates). */
export const TemplateRule: Story = {
  render: function Render() {
    const [midStart, setMidStart] = useState(9)
    const templates = [weekdayTemplates[0]!, { ...weekdayTemplates[1]!, start: midStart }, weekdayTemplates[2]!]
    const errors = validateDayTemplates(templates)
    return (
      <div className="flex max-w-xl flex-col gap-3 rounded-lg border border-border bg-surface p-5">
        <p className="m-0 text-card-title">Weekday templates</p>
        {templates.map((t) => (
          <div key={t.id} className="flex items-center gap-3 text-body">
            <span className="w-24 font-medium">{t.name}</span>
            <span className="tabular text-ink-muted">{formatRange(t.start, t.end, true)}</span>
          </div>
        ))}
        <label className="flex items-center gap-3 text-small text-ink-muted">
          Mid starts at
          <input type="range" min={6} max={16} step={1} value={midStart} onChange={(e) => setMidStart(Number(e.target.value))} />
          <span className="tabular">{midStart}:00</span>
        </label>
        {errors.length ? (
          <p role="alert" className="m-0 rounded-md border border-danger-border bg-danger-soft px-3 py-2 text-small text-danger">{errors.join(' ')}</p>
        ) : (
          <p className="m-0 rounded-md border border-success-border bg-success-soft px-3 py-2 text-small text-success">Back to back — no overlaps.</p>
        )}
        <p className="m-0 text-caption font-normal text-ink-subtle">Weekend: {weekendTemplates.map((t) => `${t.name} ${formatRange(t.start, t.end)}`).join(' · ')}</p>
      </div>
    )
  },
}
