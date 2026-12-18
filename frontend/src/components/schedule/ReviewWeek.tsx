import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, Pencil, Send, Sparkles, Trash2 } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { usersApi } from '../../api/users'
import { holidaysApi } from '../../api/holidays'
import { managerApi } from '../../api/manager'
import { algorithmApi, rulesApi, scheduleApi } from '../../api/schedule'
import type { ScheduleDraft } from '../../types'
import { usePageHeader } from '../layout/pageHeaderContext'
import ComplianceBadge from './ComplianceBadge'
import { useWeekCompliance } from './useWeekCompliance'
import WeekCalendar, { ShowNamesSwitch } from './WeekCalendar'
import { buildCalendarWeek, type SpotRef } from '../../lib/calendar'
import { countChanges, lastWeekKeys, reviewHours } from '../../lib/review'
import { getApiError, toISODateString } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import { Badge, Button, Callout, Card, CardHeader, HoursList, Modal, RoleDot, ScheduleCalendarLegend, SegmentedControl } from '../../ui'

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const monthDay = (d: Date) => d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export interface ReviewWeekProps {
  weekStart: Date
  schedule: ScheduleDraft
  /** A person or open spot was clicked: open the same spot panel as the builder. */
  onSpot: (spot: SpotRef) => void
  /** Leave the review but keep the draft (back arrow, Save for later). */
  onLeave: () => void
  /** Keep the draft and open it in the full builder (assistant, By person, More). */
  onEdit: () => void
}

/**
 * Manager · Review a built week (IMPLEMENTATION.md 3c, story Screens / Manager · Review a built week).
 * Shown on /manager/schedule while the week is a draft. Changes from last week are dashed "New";
 * nothing reaches the team until Publish.
 */
export default function ReviewWeek({ weekStart, schedule, onSpot, onLeave, onEdit }: ReviewWeekProps) {
  const qc = useQueryClient()
  const week = toISODateString(weekStart)
  const weekEnd = addDays(weekStart, 6)
  const lastStart = addDays(weekStart, -7)

  const [showNames, setShowNames] = useState(false)
  const [postOpen, setPostOpen] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts', week, toISODateString(weekEnd)],
    queryFn: () => shiftsApi.list({ week_start: week, week_end: toISODateString(weekEnd) }),
  })
  const { data: lastShifts = [] } = useQuery({
    queryKey: ['shifts', toISODateString(lastStart), toISODateString(addDays(lastStart, 6))],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(lastStart), week_end: toISODateString(addDays(lastStart, 6)) }),
  })
  const { data: templates = [] } = useQuery({ queryKey: ['templates'], queryFn: shiftsApi.listTemplates })
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: usersApi.list })
  const { data: algorithms = [] } = useQuery({ queryKey: ['algorithms'], queryFn: algorithmApi.listAlgorithms })
  const { data: settings } = useQuery({ queryKey: ['scheduling-settings'], queryFn: rulesApi.getSettings })
  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays-check', week, toISODateString(weekEnd)],
    queryFn: () => holidaysApi.check(week, toISODateString(weekEnd)),
  })
  const { data: openReasons = [] } = useQuery({ queryKey: ['open-reasons', week], queryFn: () => shiftsApi.openReasons(week) })
  const { data: compliance } = useWeekCompliance(week)

  const built = schedule.algorithm_used
  const fallback = (algorithms.find((a) => a.default) ?? algorithms[0])?.key ?? 'balanced_hours'
  const [strategy, setStrategy] = useState<string>(built ?? fallback)
  useEffect(() => { setStrategy(built ?? fallback) }, [built, fallback])

  const holidayByDate = new Map(holidays.map((h) => [h.date, h]))
  const lastKeys = useMemo(
    () => lastWeekKeys(buildCalendarWeek(lastStart, lastShifts, templates, users)),
    [lastShifts, templates, users], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const cal = useMemo(() => buildCalendarWeek(weekStart, shifts, templates, users, {
    today: toISODateString(new Date()),
    lastWeek: lastKeys ?? undefined,
    extra: (date) => {
      const h = holidayByDate.get(date)
      return h ? <Badge tone={h.is_closed ? 'danger' : 'info'} dot={false} className="mt-1">{h.is_closed ? 'Closed' : h.name}</Badge> : undefined
    },
  }), [weekStart, shifts, templates, users, lastKeys, holidays]) // eslint-disable-line react-hooks/exhaustive-deps
  const changes = countChanges(cal)
  const hours = useMemo(() => reviewHours(shifts, users), [shifts, users])
  const totalHours = Math.round(shifts.filter((s) => s.assigned_to && s.status !== 'cancelled').reduce((n, s) => n + (s.duration_hours || 0), 0))
  const budget = settings?.weekly_hours_budget
  const issues = compliance?.violations.length ?? 0
  const openCount = openReasons.reduce((n, r) => n + r.open_count, 0)

  const refresh = () => {
    for (const k of ['shifts', 'open-reasons', 'compliance', 'manager-decisions', 'schedules']) qc.invalidateQueries({ queryKey: [k] })
  }
  const rebuild = useMutation({
    mutationFn: () => algorithmApi.run({ week_start: week, algorithm: strategy, params: {}, schedule_id: schedule.id }),
    onSuccess: () => {
      refresh(); setProblem(null)
      showToast(`Rebuilt with ${algorithms.find((a) => a.key === strategy)?.label ?? 'the new strategy'}`)
    },
    onError: (e) => setProblem(getApiError(e, "Couldn't rebuild the week. Nothing was changed.")),
  })
  const publish = useMutation({
    mutationFn: async () => {
      await scheduleApi.publish(schedule.id)
      let notified = 0
      if (postOpen) for (const o of openReasons.filter((r) => r.can_post && !r.is_open_for_pickup)) notified += (await managerApi.postShift(o.shift_id)).notified
      return notified
    },
    onSuccess: (notified) => {
      refresh()
      showToast(`Published. ${plural(hours.people, 'person', 'people')} can see their shifts${postOpen && openReasons.length ? `; open spots posted to ${plural(notified, 'person', 'people')} who can take them` : ''}`, { icon: Send })
    },
    onError: (e) => { refresh(); setProblem(getApiError(e, "Couldn't publish the week.")) },
  })
  const discard = useMutation({
    mutationFn: () => scheduleApi.remove(schedule.id, true),
    onSuccess: () => { setConfirmDiscard(false); refresh(); showToast(`Draft for the week of ${monthDay(weekStart)} discarded`, { icon: Trash2 }) },
    onError: (e) => { setConfirmDiscard(false); setProblem(getApiError(e, "Couldn't discard the draft.")) },
  })

  const publishBlocked = issues > 0
  usePageHeader({
    title: `Week of ${monthDay(weekStart)}`,
    leading: (
      <button type="button" aria-label="Back to the schedule" onClick={onLeave} className="-ml-2 grid h-9 w-9 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-surface-subtle">
        <ChevronLeft size={20} aria-hidden />
      </button>
    ),
    status: (
      <div className="hidden items-center gap-2 sm:flex">
        <Badge>Draft</Badge>
        <ComplianceBadge weekStart={week} />
      </div>
    ),
    footer: (
      <div className="flex flex-wrap items-center gap-2">
        {/* Phones: one row of buttons; the sentence only when something blocks publishing. */}
        <span className={`min-w-[200px] flex-1 text-small text-ink-muted ${publishBlocked ? '' : 'hidden sm:block'}`}>
          {publishBlocked
            ? <span className="text-danger">Fix {plural(issues, 'labour rule problem')} before publishing. Click the labour rules badge to see {issues === 1 ? 'it' : 'them'}.</span>
            : <>Nothing is sent until you publish. {plural(hours.people, 'person', 'people')} will get their schedule.</>}
        </span>
        <span className="flex w-full items-center gap-2 sm:w-auto">
          <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>
            <span className="sm:hidden">Discard</span><span className="hidden sm:inline">Discard draft</span>
          </Button>
          <Button variant="secondary" onClick={onLeave}>Save for later</Button>
          <Button icon={Send} disabled={publishBlocked} loading={publish.isPending} onClick={() => publish.mutate()} className="ml-auto sm:ml-0">
            <span className="sm:hidden">Publish</span><span className="hidden sm:inline">Publish to workers</span>
          </Button>
        </span>
      </div>
    ),
  }, [week, issues, hours.people, publish.isPending, postOpen, openReasons, schedule.id])

  const onWorkerClick = (d: number, b: number, w: number) => {
    const ref = cal.refs[d]?.[b]?.[w]
    if (ref) onSpot(ref)
  }
  const label = (key: string | null | undefined) => algorithms.find((a) => a.key === key)?.label ?? key ?? ''
  const holidayNotes = holidays.filter((h) => !h.is_closed).map((h) => {
    const date = new Date(`${h.date}T12:00:00`)
    const working = new Set(shifts.filter((s) => s.date === h.date && s.assigned_to).map((s) => s.assigned_to)).size
    return `${date.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })} is ${h.name}: ${plural(working, 'person', 'people')} working it.`
  })
  const summary = [
    `${cal.filled} of ${cal.spots} spots filled`,
    cal.open ? `${cal.open} open` : 'none open',
    `${totalHours}${budget ? ` of ${budget} budgeted` : ''} h`,
    lastKeys ? `${plural(changes, 'change')} from last week, shown dashed` : 'nothing scheduled last week to compare with',
  ].join(' · ')

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-wrap items-center gap-4 rounded-lg bg-primary-soft px-4 py-5 md:px-6">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-on-primary"><Sparkles size={20} aria-hidden /></span>
        <div className="min-w-[240px] flex-1">
          <p className="m-0 text-[17px] font-semibold leading-6 text-primary-soft-ink">
            {built ? `Shiftkiq built this week with ${label(built)}` : 'This week is a draft'}
          </p>
          <p className="m-0 mt-0.5 text-ink-muted">{summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {algorithms.length > 0 && (
            <SegmentedControl label="How to build" options={algorithms.map((a) => ({ value: a.key, label: a.label }))} value={strategy} onChange={setStrategy} />
          )}
          <Button variant="secondary" size="sm" loading={rebuild.isPending} onClick={() => rebuild.mutate()}>
            {built ? (strategy === built ? 'Rebuild' : `Rebuild with ${label(strategy)}`) : 'Build week'}
          </Button>
        </div>
      </section>

      {problem && <Callout tone="danger" title="Nothing was changed">{problem}</Callout>}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 text-small text-ink-subtle">Each outline is one of your shift templates. They run back to back and never overlap. Click a person to change the spot.</span>
          <Button variant="ghost" size="sm" icon={Pencil} onClick={onEdit}>Edit in the builder</Button>
          <span className="hidden md:inline"><ShowNamesSwitch on={showNames} onChange={setShowNames} /></span>
        </div>
        <WeekCalendar days={cal.days} showNames={showNames} onWorkerClick={onWorkerClick} />
        <div className="flex flex-wrap items-center gap-4">
          <ScheduleCalendarLegend review />
          {holidayNotes.map((n) => <span key={n} className="text-caption font-normal text-ink-subtle">{n}</span>)}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Hours per person" actions={<span className="text-caption font-normal text-ink-subtle">scheduled / target</span>} />
          <div className="px-5 pb-4 pt-3">
            {hours.rows.length > 0 && <HoursList rows={hours.rows} />}
            <p className="m-0 mt-3 text-small text-ink-muted">{hours.summary}</p>
          </div>
        </Card>
        <Card>
          <CardHeader title={openCount ? `Why ${openCount} ${openCount === 1 ? 'is' : 'are'} open` : 'Every spot is filled'} />
          {openReasons.length > 0 ? (
            <>
              <ul className="m-0 list-none divide-y divide-border px-5 py-1">
                {openReasons.map((o) => (
                  <li key={o.shift_id} className="py-2.5 text-small">
                    <b className="flex items-center gap-2 text-body font-semibold">
                      <RoleDot color={o.role_color} />{o.title}{o.open_count > 1 && <Badge tone="warning" dot={false}>{o.open_count} open</Badge>}
                    </b>
                    <span className="text-ink-muted">{o.reason}</span>
                  </li>
                ))}
              </ul>
              <div className="px-5 pb-4">
                <Button variant="secondary" size="sm" block icon={postOpen ? Check : undefined} aria-pressed={postOpen} onClick={() => setPostOpen((p) => !p)}>
                  {postOpen ? 'Open spots will be posted when published' : 'Post open spots when published'}
                </Button>
              </div>
            </>
          ) : (
            <p className="m-0 px-5 pb-4 pt-3 text-small text-ink-muted">Nobody needs to be found. Publish when it looks right.</p>
          )}
        </Card>
      </div>

      <Modal
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title={`Discard the draft for the week of ${monthDay(weekStart)}?`}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmDiscard(false)}>Keep draft</Button>
          <Button variant="danger" icon={Trash2} loading={discard.isPending} onClick={() => discard.mutate()}>Discard draft</Button>
        </>}
      >
        <p className="m-0">The shifts this build made are removed. Shifts made by hand, and anything with a swap, bid or clock-in, are kept. Your team never saw this draft.</p>
      </Modal>
    </div>
  )
}
