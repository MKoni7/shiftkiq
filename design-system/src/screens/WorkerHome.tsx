import { Bell, ChevronRight } from 'lucide-react'
import { Badge } from '../components/Badge'
import { Button } from '../components/Button'
import { ClockCard } from '../components/ClockCard'
import { IconButton, TabBar } from '../components/Navigation'
import { Avatar, RoleDot } from '../components/Person'
import { workerTabs } from './nav'

const upcoming = [
  { day: 'Fri', date: 9, time: '2:00 – 8:00 PM', role: 'Grill · Mid', color: 'amber', href: '/worker/swaps?shift=fri' },
  { day: 'Sun', date: 11, time: '3:00 – 8:00 PM', role: 'Grill · Afternoon', color: 'amber', href: '/worker/schedule' },
]

/**
 * Worker home on the phone (/worker/dashboard). The clock leads around shift start; then the rest
 * of the week; then shifts up for grabs that fit their availability and the rules.
 * The parent must give it a height (e.g. h-[100dvh]).
 */
export function WorkerHome() {
  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas text-ink">
      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 pb-5 pt-6">
        <header className="flex items-center gap-3">
          <div className="flex-1">
            <p className="m-0 text-small text-ink-subtle">Wednesday, Oct 7</p>
            <h1 className="m-0 mt-0.5 text-[26px] font-650 leading-8 tracking-[-0.02em]">Hi Sarah</h1>
          </div>
          <IconButton icon={Bell} label="Notifications" count={1} className="h-11 w-11" />
          <Avatar name="Sarah Lee" size="lg" />
        </header>

        <ClockCard state="before" now="1:54 PM" stateLabel="Starts in 6 min" shift="Grill · Mid · 2:00 – 8:00 PM" roleColor="amber" location="Main St" onClock={() => {}} />

        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline">
            <h2 className="m-0 flex-1 text-[17px] font-semibold leading-6">Rest of your week</h2>
            <span className="text-small tabular text-ink-subtle">29 h scheduled</span>
          </div>
          <div className="divide-y divide-border rounded-lg border border-border bg-surface shadow-sm">
            {upcoming.map((s) => (
              <a key={s.date} href={s.href} className="flex min-h-12 items-center gap-3.5 px-4 py-3 text-ink no-underline">
                <span className="w-9 text-center text-caption font-normal text-ink-subtle">
                  {s.day}<b className="block text-[17px] font-semibold leading-[22px] tabular text-ink">{s.date}</b>
                </span>
                <span className="flex-1">
                  <span className="block font-medium tabular">{s.time}</span>
                  <span className="flex items-center gap-1.5 text-small text-ink-subtle"><RoleDot color={s.color} /> {s.role}</span>
                </span>
                <ChevronRight size={18} className="text-ink-subtle" aria-hidden />
              </a>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <h2 className="m-0 text-[17px] font-semibold leading-6">Up for grabs</h2>
          <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="flex-1">
                <p className="m-0 font-semibold">Thu, Oct 8 · 8:00 PM – 12:00 AM</p>
                <p className="m-0 mt-0.5 flex items-center gap-1.5 text-small text-ink-muted"><RoleDot color="amber" /> Grill · Close · offered by Priya S.</p>
              </div>
              <Badge>+4 h</Badge>
            </div>
            <p className="m-0 text-small text-ink-subtle">Fits your availability and every rule. No manager approval needed: it's yours as soon as you tap.</p>
            <Button variant="secondary" block>Pick it up</Button>
          </div>
        </section>
      </div>
      <TabBar items={workerTabs('home')} />
    </div>
  )
}
