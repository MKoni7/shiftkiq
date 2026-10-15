import { useState } from 'react'
import { ChevronLeft, Send, Sparkles } from 'lucide-react'
import { AppShell } from '../components/AppShell'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { Card, CardHeader } from '../components/Card'
import { ComplianceBadge } from '../components/ComplianceBadge'
import { HoursList } from '../components/HoursList'
import { Sidebar, TopBar } from '../components/Navigation'
import { SegmentedControl } from '../components/SegmentedControl'
import { ScheduleCalendar, ScheduleCalendarLegend } from '../components/ScheduleCalendar'
import { calendarNextWeekDraft, fairness, openReasonsNextWeek, strategies } from '../data/demo'
import { ShowNamesSwitch } from './ScheduleBuilder'
import { managerNav } from './nav'

type Strategy = (typeof strategies)[number]['value']

/**
 * After "Build schedule" (algorithmApi.run): the draft week with changes from last week dashed,
 * strategy switcher, fairness and why shifts are open. Nothing is sent until Publish.
 */
export function ReviewWeek() {
  const [strategy, setStrategy] = useState<Strategy>('fair_hours')
  const [showNames, setShowNames] = useState(false)
  const days = calendarNextWeekDraft.map((d) =>
    d.date === 12 ? { ...d, extra: <Badge tone="info" dot={false} className="mt-1 h-[18px] text-[11px]">Thanksgiving</Badge> } : d,
  )
  return (
    <AppShell
      sidebar={<Sidebar groups={managerNav('schedule')} tag="Main St" />}
      topbar={
        <TopBar
          leading={<a href="/manager/schedule" aria-label="Back to this week" className="-ml-2 grid h-9 w-9 place-items-center rounded-md text-ink-muted hover:bg-surface-subtle"><ChevronLeft size={20} aria-hidden /></a>}
          title="Week of Oct 12"
          status={<><Badge>Draft</Badge><ComplianceBadge issues={0} /></>}
          notifications={2} userName="Maya Reyes"
        />
      }
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-small text-ink-muted">Nothing is sent until you publish. 14 people will get their schedule.</span>
          <Button variant="ghost">Discard draft</Button>
          <Button variant="secondary">Save for later</Button>
          <Button icon={Send}>Publish to workers</Button>
        </div>
      }
    >
      <section className="flex flex-wrap items-center gap-4 rounded-lg bg-primary-soft px-6 py-5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-on-primary"><Sparkles size={20} aria-hidden /></span>
        <div className="min-w-[260px] flex-1">
          <p className="m-0 text-[17px] font-semibold leading-6 text-primary-soft-ink">Shiftkiq built this week with {strategies.find((s) => s.value === strategy)!.label}</p>
          <p className="m-0 mt-0.5 text-ink-muted">45 of 49 spots filled · 4 open · 278 of 300 budgeted h · 9 changes from last week, shown dashed</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl label="How to build" options={[...strategies]} value={strategy} onChange={setStrategy} />
          <Button variant="secondary" size="sm">Rebuild</Button>
        </div>
      </section>

      <div className="-mb-2 flex items-center gap-2">
        <span className="flex-1 text-small text-ink-subtle">Each outline is one of your shift templates. They run back to back and never overlap.</span>
        <ShowNamesSwitch on={showNames} onChange={setShowNames} />
      </div>
      <div>
        <ScheduleCalendar days={days} showNames={showNames} onBlockClick={() => {}} onWorkerClick={() => {}} />
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <ScheduleCalendarLegend review />
          <span className="text-caption font-normal text-ink-subtle">Mon, Oct 12 is Thanksgiving: the 7 people working it get public holiday pay, already in the budget.</span>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Hours per person" actions={<span className="text-caption font-normal text-ink-subtle">scheduled / target</span>} />
          <div className="px-5 pb-4 pt-3">
            <HoursList rows={fairness} />
            <p className="m-0 mt-3 text-small text-ink-muted">Everyone is within 4 h of their target. Nobody is past 44 h.</p>
          </div>
        </Card>
        <Card>
          <CardHeader title={`Why ${openReasonsNextWeek.length} are open`} />
          <ul className="m-0 list-none divide-y divide-border px-5 py-1">
            {openReasonsNextWeek.map((o) => (
              <li key={o.title} className="py-2.5 text-small">
                <b className="block text-body font-semibold">{o.title}</b>
                <span className="text-ink-muted">{o.reason}</span>
              </li>
            ))}
          </ul>
          <div className="px-5 pb-4"><Button variant="secondary" size="sm" block>Post open spots when published</Button></div>
        </Card>
      </div>
    </AppShell>
  )
}
