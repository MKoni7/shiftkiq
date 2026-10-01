import { useState } from 'react'
import { ChevronLeft, ChevronRight, Copy, MoreHorizontal, Sparkles } from 'lucide-react'
import { AppShell } from '../components/AppShell'
import { AssistantPanel, type AssistantPreview } from '../components/AssistantPanel'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { Card, CardHeader } from '../components/Card'
import { ComplianceBadge } from '../components/ComplianceBadge'
import { Sidebar, TopBar } from '../components/Navigation'
import { RoleDot } from '../components/Person'
import { WeekGrid, WeekGridLegend } from '../components/WeekGrid'
import { assistantPreview, openShiftsThisWeek, thisWeek, thisWeekDays } from '../data/demo'
import { managerNav } from './nav'

export interface ScheduleBuilderProps {
  /** Show the assistant with a preview open (for the story). */
  withPreview?: boolean
}

/**
 * The manager's main canvas (/manager/schedule): week grid, open shifts with reasons in a side
 * rail, "Ask to change" above the grid, labour rules always visible in the top bar.
 */
export function ScheduleBuilder({ withPreview = false }: ScheduleBuilderProps) {
  const [ask, setAsk] = useState(withPreview ? 'Give Sarah Friday off and keep the grill covered' : '')
  const [preview, setPreview] = useState<AssistantPreview | null>(withPreview ? assistantPreview : null)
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
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" iconOnly icon={ChevronLeft} aria-label="Previous week" />
        <Button variant="secondary" size="sm">This week</Button>
        <Button variant="secondary" size="sm" iconOnly icon={ChevronRight} aria-label="Next week" />
        <span className="ml-2 font-semibold">Oct 5 – 11, 2026</span>
        <span className="ml-2 text-small text-ink-subtle">49 shifts · 44 filled · 5 open · 362 of 380 budgeted h</span>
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

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <WeekGrid days={thisWeekDays} roles={thisWeek} onShiftClick={() => {}} />
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <WeekGridLegend />
            <span className="text-caption font-normal text-ink-subtle">Drag a person onto a shift to assign. Rules are checked on drop.</span>
          </div>
        </div>

        <aside className="flex flex-col gap-4">
          <Card>
            <CardHeader title={`${openShiftsThisWeek.length} open shifts`} actions={<Button variant="secondary" size="sm">Post all to team</Button>} />
            <div className="divide-y divide-border">
              {openShiftsThisWeek.map((o) => (
                <div key={o.id} className="flex flex-col gap-1.5 px-5 py-3.5">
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
            Ana reaches 48 h after covering Jordan: 4 h of overtime pay, and no more shifts this week. Prep shifts need a 30-min meal break after 5 h.
          </Callout>
        </aside>
      </div>
    </AppShell>
  )
}
