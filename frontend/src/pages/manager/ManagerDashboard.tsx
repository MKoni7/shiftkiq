import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Calendar, ClipboardList, Clock, ShieldAlert, ShieldCheck, Sparkles, TrendingUp, Users } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { scheduleApi, rulesApi } from '../../api/schedule'
import { timeClockApi } from '../../api/timeClock'
import { auditApi } from '../../api/audit'
import AnnouncementBanner from '../../components/common/AnnouncementBanner'
import AssistantPanel from '../../components/schedule/AssistantPanel'
import DecisionList from '../../components/manager/DecisionList'
import { useDecisions } from '../../components/manager/useDecisions'
import { useWeekCompliance } from '../../components/schedule/useWeekCompliance'
import { usePageHeader } from '../../components/layout/pageHeaderContext'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { useAuthStore } from '../../store/authStore'
import { getMondayOfWeek, toISODateString } from '../../lib/utils'
import {
  ActivityFeed, Badge, Card, CardHeader, EmptyState, PersonChip, StatCard, buttonClasses, formatHour, formatRange, parseTime,
} from '../../ui'

const clockTime = (iso: string) => formatHour(new Date(iso).getHours() + new Date(iso).getMinutes() / 60, true)

function activityWhen(iso: string): string {
  const d = new Date(iso)
  const time = clockTime(iso)
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('en-CA', { weekday: 'short' })} ${time}`
}

/**
 * Manager · Today (/manager/dashboard). Leads with what needs a human, each with Shiftkiq's suggested fix;
 * then who is working today; then what happened while you were away. Story: Screens / Manager · Today.
 */
export default function ManagerDashboard() {
  const user = useAuthStore((s) => s.user)
  const now = new Date()
  const weekStart = getMondayOfWeek(now)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)
  const week = toISODateString(weekStart)
  const nextWeek = new Date(weekStart)
  nextWeek.setDate(nextWeek.getDate() + 7)
  const today = toISODateString(now)

  usePageHeader({ title: `Today · ${now.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })}` }, [today])

  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ['shifts', 'week', week],
    queryFn: () => shiftsApi.list({ week_start: week, week_end: toISODateString(weekEnd) }),
  })
  const { data: decisions } = useDecisions(week)
  const { data: settings } = useQuery({ queryKey: ['scheduling-settings'], queryFn: rulesApi.getSettings })
  const { data: compliance } = useWeekCompliance(week)
  const { data: clockedIn = [] } = useQuery({ queryKey: ['time-clock', 'team-active'], queryFn: timeClockApi.teamActive, refetchInterval: 60_000 })
  const { data: audit } = useQuery({ queryKey: ['audit', 'recent'], queryFn: () => auditApi.list({ limit: 50 }) })
  const { data: schedules = [] } = useQuery({ queryKey: ['schedules'], queryFn: scheduleApi.list })

  if (isLoading) return <PageLoader />

  const filled = shifts.filter((s) => s.assigned_to).length
  const open = shifts.filter((s) => s.status === 'open').length
  const hours = shifts.filter((s) => s.assigned_to).reduce((sum, s) => sum + (s.duration_hours || 0), 0)
  const budget = settings?.weekly_hours_budget ?? null
  const waiting = decisions?.total ?? 0
  const counts = decisions?.counts
  const issues = compliance?.violations.length ?? 0
  const notes = (compliance?.warnings.length ?? 0) + (compliance?.overtime.length ?? 0)
  const since = Date.now() - 24 * 3600 * 1000
  const handled = (audit?.logs ?? []).filter((l) => new Date(l.created_at).getTime() >= since).length
  const nextDraft = schedules.find((s) => s.week_start === toISODateString(nextWeek) && s.status === 'draft')

  const todays = shifts
    .filter((s) => s.date === today && s.assigned_to)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
  const activeBy = new Map(clockedIn.map((e) => [e.user_id, e]))
  const nowHours = now.getHours() + now.getMinutes() / 60

  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening'
  const breakdown = counts
    ? [counts.time_off && `${counts.time_off} time off`, counts.open_shift && `${counts.open_shift} open`, counts.swap && `${counts.swap} swap${counts.swap === 1 ? '' : 's'}`].filter(Boolean).join(' · ')
    : ''

  return (
    <div className="mx-auto flex w-full max-w-[1192px] flex-col gap-6">
      <AnnouncementBanner />

      <div className="flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-[28px] font-650 leading-[34px] tracking-[-0.02em]">{greeting}, {user?.first_name}</h1>
          <p className="m-0 mt-1.5 text-[15px] leading-[22px] text-ink-muted">
            Shiftkiq handled {handled} thing{handled === 1 ? '' : 's'} since yesterday.{' '}
            {waiting ? `${waiting} need${waiting === 1 ? 's' : ''} your decision.` : 'Nothing needs your decision.'}
          </p>
        </div>
        <Link to="/manager/schedule" className={buttonClasses({ variant: 'secondary' })}>Open this week</Link>
        <Link to={`/manager/schedule?week=${toISODateString(nextWeek)}`} className={buttonClasses()}>
          <Sparkles size={16} aria-hidden /> {nextDraft ? "Review next week's draft" : 'Plan next week'}
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Calendar} label="Shifts this week" value={shifts.length} delta={`${filled} filled · ${open} open`} />
        <StatCard icon={ClipboardList} tone={waiting ? 'warning' : 'success'} label="Need your decision" value={waiting} delta={breakdown || 'All caught up'} />
        {budget ? (
          <StatCard icon={TrendingUp} tone={hours <= budget ? 'success' : 'warning'} label="Hours vs budget" value={`${Math.round(hours)} h`} delta={`of ${budget} h budgeted`} />
        ) : (
          <Link to="/manager/rules" className="rounded-lg no-underline">
            <StatCard icon={TrendingUp} label="Hours scheduled" value={`${Math.round(hours)} h`} delta="Set a weekly budget in Scheduling rules" />
          </Link>
        )}
        <StatCard
          icon={issues ? ShieldAlert : ShieldCheck}
          tone={issues ? 'danger' : 'success'}
          label="Labour rules"
          value={compliance ? (issues ? `${issues} issue${issues === 1 ? '' : 's'}` : 'OK') : '…'}
          delta={issues ? 'Fix before publishing' : notes ? `${notes} thing${notes === 1 ? '' : 's'} to know` : 'Nothing to note'}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader title="Needs your decision" actions={waiting ? <Badge tone="warning">{waiting} waiting</Badge> : undefined} />
            {decisions ? <DecisionList items={decisions.items} /> : <p className="m-0 p-5 text-ink-muted">Checking…</p>}
            {decisions && decisions.counts.open_shift > decisions.items.filter((i) => i.kind === 'open_shift').length && (
              <p className="m-0 border-t border-border px-5 py-3 text-small text-ink-muted">
                Showing the next {decisions.items.filter((i) => i.kind === 'open_shift').length} of {decisions.counts.open_shift} open shifts.{' '}
                <Link to="/manager/schedule" className="font-medium text-primary">See them all on the schedule</Link>
              </p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="On the floor today"
              actions={<span className="text-small text-ink-subtle">{todays.length} working · {todays.filter((s) => activeBy.has(s.assigned_to!)).length} clocked in</span>}
            />
            {todays.length === 0 ? (
              <EmptyState icon={Users} title="Nobody is scheduled today" className="py-8" />
            ) : (
              <div className="divide-y divide-border">
                {todays.map((s) => {
                  const start = parseTime(s.start_time)
                  const end = parseTime(s.end_time, true)
                  const entry = activeBy.get(s.assigned_to!)
                  return (
                    <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                      <PersonChip
                        name={s.assigned_worker_name ?? 'Someone'}
                        meta={`${s.worker_type_name ?? s.title} · ${formatRange(start, end, true)}`}
                        roleColor={s.worker_type_color}
                        className="flex-1"
                      />
                      {entry ? <Badge tone="success">Clocked in {clockTime(entry.clock_in)}</Badge>
                        : nowHours >= end ? <Badge>Finished</Badge>
                        : nowHours >= start ? <Badge tone="warning">Not clocked in</Badge>
                        : <Badge>Starts at {formatHour(start, true)}</Badge>}
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <AssistantPanel weekStart={week} compact={false} />
          <Card>
            <CardHeader title="Handled for you" actions={<Link to="/manager/activity" className="text-small font-medium text-primary hover:text-primary-hover">Activity log</Link>} />
            {audit?.logs.length ? (
              <ActivityFeed items={audit.logs.slice(0, 5).map((l) => ({ id: l.id, when: activityWhen(l.created_at), text: l.summary }))} className="px-5 pb-4 pt-2" />
            ) : (
              <EmptyState icon={Clock} title="Nothing yet" className="py-8">Changes and automatic approvals show up here.</EmptyState>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
