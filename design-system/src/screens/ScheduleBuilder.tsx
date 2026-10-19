import { useState } from 'react'
import { ChevronLeft, ChevronRight, Clock, Copy, MoreHorizontal, Sparkles, Users } from 'lucide-react'
import { AppShell } from '../components/AppShell'
import { AssistantPanel, type AssistantPreview } from '../components/AssistantPanel'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { Card, CardHeader } from '../components/Card'
import { ComplianceBadge } from '../components/ComplianceBadge'
import { Sidebar, TopBar } from '../components/Navigation'
import { RoleDot } from '../components/Person'
import { PersonSchedule, PersonScheduleLegend } from '../components/PersonSchedule'
import { ScheduleCalendar, ScheduleCalendarLegend } from '../components/ScheduleCalendar'
import { SegmentedControl } from '../components/SegmentedControl'
import {
  assistantPreview, calendarThisWeek, openShiftsThisWeek, openSpotsByDayThisWeek, peopleThisWeek, personDaysThisWeek,
} from '../data/demo'
import { managerNav } from './nav'

export interface ScheduleBuilderProps {
  /** Show the assistant with a preview open (for the story). */
  withPreview?: boolean
  /** By hour (calendar) or By person (one row per person). In the app: /manager/schedule?view=person. */
  view?: ScheduleView
}

export type ScheduleView = 'hour' | 'person'

export const scheduleViews = [
  { value: 'hour' as const, label: 'By hour', icon: Clock },
  { value: 'person' as const, label: 'By person', icon: Users },
]

/**
 * The manager's main canvas (/manager/schedule): an hour-by-hour week where each shift template is
 * an outline holding its people; open spots with reasons below; "Ask to change" above; labour rules
 * always visible in the top bar.
 */
export function ScheduleBuilder({ withPreview = false, view: initialView = 'hour' }: ScheduleBuilderProps) {
  const [view, setView] = useState<ScheduleView>(initialView)
  const [ask, setAsk] = useState(withPreview ? 'Give Sarah Friday off and keep the grill covered' : '')
  const [preview, setPreview] = useState<AssistantPreview | null>(withPreview ? assistantPreview : null)
  const [showNames, setShowNames] = useState(false)
  return (
    <AppShell
      sidebar={<Sidebar groups={managerNav('schedule')} tag="Main St" />}
      topbar={
        <TopBar
          title="Week of Oct 5"
          status={<><Badge tone="success">Published</Badge><ComplianceBadge issues={0} notes={2} /></>}
          messages={5} notifications={2} userName="Maya Reyes"
        />
      }
    >
      <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
        <Button variant="secondary" size="sm" iconOnly icon={ChevronLeft} aria-label="Previous week" />
        <Button variant="secondary" size="sm">This week</Button>
        <Button variant="secondary" size="sm" iconOnly icon={ChevronRight} aria-label="Next week" />
        <span className="ml-2 whitespace-nowrap font-semibold">Oct 5 – 11, 2026</span>
        <span className="ml-2 hidden min-w-0 truncate text-small text-ink-subtle xl:inline">44 of 49 spots filled · 274 of 300 h</span>
        <span className="flex-1" />
        <Button variant="ghost" size="sm" icon={MoreHorizontal}>More</Button>
        <Button variant="secondary" size="sm" icon={Copy}>Copy last week</Button>
        <Button size="sm" icon={Sparkles}>Build next week</Button>
      </div>

      <AssistantPanel
        compact={!preview}
        preview={preview}
        value={ask}
        onChange={(v) => { setAsk(v); setPreview(null) }}
        onPreview={() => setPreview(assistantPreview)}
        onApply={() => setPreview(null)}
        onCancel={() => setPreview(null)}
      />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl label="Schedule view" options={scheduleViews} value={view} onChange={setView} />
          <span className="flex-1" />
          {view === 'hour'
            ? <ShowNamesSwitch on={showNames} onChange={setShowNames} />
            : <span className="text-small text-ink-subtle">{peopleThisWeek.length} people · by name</span>}
        </div>
        {view === 'hour' ? (
          <div>
            <ScheduleCalendar days={calendarThisWeek} now={8.9} showNames={showNames} onBlockClick={() => {}} onWorkerClick={() => {}} />
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <ScheduleCalendarLegend />
              <span className="text-caption font-normal text-ink-subtle">Drag a person onto a spot to assign. Rules are checked on drop.</span>
            </div>
          </div>
        ) : (
          <div>
            <PersonSchedule
              days={personDaysThisWeek} people={peopleThisWeek} openSpots={openSpotsByDayThisWeek} budget={300}
              onShiftClick={() => {}} onOpenClick={() => {}} onEmptyClick={() => {}}
            />
            <PersonScheduleLegend className="mt-3" />
            <p className="m-0 mt-2 text-caption font-normal text-ink-subtle">Click an empty day to add a shift for that person. Rules are checked before it's saved.</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title={`${openShiftsThisWeek.length} open spots`} actions={<Button variant="secondary" size="sm">Post all to team</Button>} />
          <div className="grid grid-cols-1 md:grid-cols-2">
            {openShiftsThisWeek.map((o) => (
              <div key={o.id} className="flex flex-col gap-1.5 border-b border-border px-5 py-3.5 md:odd:border-r">
                <div className="flex items-center gap-2 font-semibold"><RoleDot color={o.color} />{o.title}</div>
                <p className="m-0 text-small text-ink-muted">{o.reason}</p>
                {o.suggestion && (
                  <div className="flex items-center gap-2">
                    <Button size="sm">{o.suggestion.label}</Button>
                    <span className="text-caption font-normal text-ink-subtle">{o.suggestion.note}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
        <Callout tone="warning" title="2 things to know">
          Ana reaches 43 h after covering Jordan, 1 h under the overtime line, so avoid adding shifts. Opening shifts need a 30-min meal break after 5 h.
        </Callout>
      </div>
    </AppShell>
  )
}

/** Toggle that shows template names on every outline (touch screens can't hover). */
export function ShowNamesSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} className="inline-flex h-8 items-center gap-2 px-1 text-small font-medium text-ink-muted">
      <span aria-hidden className={`relative h-[18px] w-[30px] rounded-full transition-colors ${on ? 'bg-primary' : 'bg-border-strong'}`}>
        <span className={`absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-transform ${on ? 'translate-x-3' : ''}`} />
      </span>
      Show shift names
    </button>
  )
}
