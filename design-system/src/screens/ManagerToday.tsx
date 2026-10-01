import { useState } from 'react'
import { AlertTriangle, ArrowLeftRight, Calendar, Check, ClipboardList, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import { AppShell } from '../components/AppShell'
import { AssistantPanel } from '../components/AssistantPanel'
import { Badge } from '../components/Badge'
import { Button, buttonClasses } from '../components/Button'
import { Card, CardHeader } from '../components/Card'
import { DecisionItem } from '../components/Decision'
import { ActivityFeed } from '../components/ActivityFeed'
import { Sidebar, TopBar } from '../components/Navigation'
import { PersonChip } from '../components/Person'
import { StatCard } from '../components/StatCard'
import { activity, assistantExamples } from '../data/demo'
import { managerNav } from './nav'

const onFloor = [
  { name: 'Sarah Lee', meta: 'Grill · 9:00 AM – 5:00 PM', color: 'amber', status: <Badge tone="success">Clocked in 8:54 AM</Badge> },
  { name: 'Lena Ortiz', meta: 'Shift lead · 7:00 AM – 3:00 PM', color: 'indigo', status: <Badge tone="success">Clocked in 6:58 AM</Badge> },
  { name: 'Ana Kim', meta: 'Cashier · 11:00 AM – 7:00 PM · covering Jordan', color: 'teal', status: <Badge>Starts in 2 h</Badge> },
  { name: 'Dev Rao', meta: 'Grill · 5:00 PM – 11:00 PM', color: 'amber', status: <Badge>Starts at 5:00 PM</Badge> },
]

/**
 * Manager landing page (/manager/dashboard). Leads with what needs a human, each paired with
 * Shiftkiq's suggested fix; then who is working; then what Shiftkiq handled on its own.
 */
export function ManagerToday() {
  const [ask, setAsk] = useState('')
  return (
    <AppShell
      sidebar={<Sidebar groups={managerNav('today')} tag="Main St" />}
      topbar={<TopBar title="Today · Wed, Oct 7" messages={5} notifications={2} userName="Maya Reyes" />}
    >
      <div className="mx-auto flex w-full max-w-[1192px] flex-col gap-6">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex-1">
            <h1 className="m-0 text-[28px] font-650 leading-[34px] tracking-[-0.02em]">Good morning, Maya</h1>
            <p className="m-0 mt-1.5 text-[15px] leading-[22px] text-ink-muted">Shiftkiq handled 14 things since yesterday. 3 need your decision.</p>
          </div>
          <a href="/manager/schedule" className={buttonClasses({ variant: 'secondary' })}>Open this week</a>
          <a href="/manager/schedule?week=2026-10-12" className={buttonClasses()}>
            <Sparkles size={16} aria-hidden /> Review next week's draft
          </a>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={Calendar} label="Shifts this week" value={49} delta="44 filled · 5 open" />
          <StatCard icon={ClipboardList} tone="warning" label="Need your decision" value={3} delta="1 time off · 1 open · 1 swap" />
          <StatCard icon={TrendingUp} tone="success" label="Hours vs budget" value="362 h" delta="of 380 h budgeted" />
          <StatCard icon={ShieldCheck} tone="success" label="Labour rules" value="OK" delta="2 things to know" />
        </div>

        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-6">
            <Card>
              <CardHeader title="Needs your decision" actions={<Badge tone="warning">3 waiting</Badge>} />
              <div className="divide-y divide-border">
                <DecisionItem
                  title="Priya Shah asks for Saturday off" kind="Time off" person="Priya Shah"
                  actions={<>
                    <Button size="sm" icon={Check}>Approve and give shift to Dev</Button>
                    <Button size="sm" variant="secondary">Approve, leave shift open</Button>
                    <Button size="sm" variant="ghost">Decline</Button>
                  </>}
                >
                  Sat, Oct 10 · her Grill shift 10:00 AM – 6:00 PM. Dev Rao can cover it with no overtime, and every rule still passes.
                </DecisionItem>
                <DecisionItem
                  title="Sat 5:00 – 11:00 PM Grill is still open" kind="Open shift" kindTone="warning" icon={AlertTriangle} iconTone="warning"
                  actions={<>
                    <Button size="sm">Offer to Marcus</Button>
                    <Button size="sm" variant="secondary">Post to everyone eligible</Button>
                  </>}
                >
                  All 3 Grill staff are unavailable: 2 not available then, 1 already working at that time. Marcus Patel works Cashier but is cross-trained on Grill and free after 5 PM, with no overtime.
                </DecisionItem>
                <DecisionItem
                  title="Ana Kim wants to swap with Jordan Lee" kind="Swap" icon={ArrowLeftRight} iconTone="brand"
                  actions={<>
                    <Button size="sm" icon={Check}>Approve swap</Button>
                    <Button size="sm" variant="ghost">Decline</Button>
                  </>}
                >
                  Thu, Oct 8 · Cashier 11:00 AM – 7:00 PM. Every rule passes. It needs you only because the shift starts in less than 24 h.
                </DecisionItem>
              </div>
            </Card>

            <Card>
              <CardHeader title="On the floor today" actions={<span className="text-small text-ink-subtle">6 working · 2 clocked in</span>} />
              <div className="divide-y divide-border">
                {onFloor.map((p) => (
                  <div key={p.name} className="flex items-center gap-3 px-5 py-3">
                    <PersonChip name={p.name} meta={p.meta} roleColor={p.color} className="flex-1" />
                    {p.status}
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <AssistantPanel value={ask} onChange={setAsk} onPreview={() => {}} onApply={() => {}} onCancel={() => {}} examples={assistantExamples} />
            <Card>
              <CardHeader title="Handled for you" actions={<a href="/manager/activity" className="text-small font-medium text-primary hover:text-primary-hover">Activity log</a>} />
              <ActivityFeed items={activity} className="px-5 pb-4 pt-2" />
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  )
}
