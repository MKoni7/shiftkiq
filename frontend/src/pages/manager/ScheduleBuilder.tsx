import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDownUp, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Copy, FileText, MoreHorizontal, Plus, Sparkles, Trash2, Users } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { usersApi } from '../../api/users'
import { holidaysApi, type Holiday } from '../../api/holidays'
import { managerApi } from '../../api/manager'
import { algorithmApi, rulesApi, scheduleApi, type AssistantPreview } from '../../api/schedule'
import { workerTypesApi } from '../../api/workerTypes'
import { timeOffApi } from '../../api/timeOff'
import { useAuthStore } from '../../store/authStore'
import AssistantPanel from '../../components/schedule/AssistantPanel'
import ComplianceBadge from '../../components/schedule/ComplianceBadge'
import { useWeekCompliance } from '../../components/schedule/useWeekCompliance'
import SpotDialog from '../../components/schedule/SpotDialog'
import HolidayDialog from '../../components/schedule/HolidayDialog'
import AddShiftDialog from '../../components/schedule/AddShiftDialog'
import WeekCalendar, { ShowNamesSwitch } from '../../components/schedule/WeekCalendar'
import ReviewWeek from '../../components/schedule/ReviewWeek'
import AddPersonShiftDialog, { type AddPersonShiftTarget } from '../../components/schedule/AddPersonShiftDialog'
import { usePageHeader } from '../../components/layout/pageHeaderContext'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { buildCalendarWeek, buildPersonWeek, isPersonSort, PERSON_SORTS, type PersonSort, type SpotRef } from '../../lib/calendar'
import { getApiError, getMondayOfWeek, toISODateString } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import {
  Badge, Button, Callout, Card, CardHeader, Modal, PersonSchedule, PersonScheduleLegend, RoleDot,
  ScheduleCalendarLegend, SegmentedControl, type WorkerRef,
} from '../../ui'

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const monthDay = (d: Date) => d.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })

/** Small menu for the toolbar's "More" button; closes on outside click and Esc. */
function MoreMenu({ children }: { children: (close: () => void) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div ref={ref} className="relative">
      <Button variant="ghost" size="sm" icon={MoreHorizontal} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>More</Button>
      {open && (
        <div role="menu" className="absolute right-0 z-30 mt-1 w-64 rounded-md border border-border bg-surface py-1 shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

type ScheduleView = 'hour' | 'person'
const VIEWS = [
  { value: 'hour' as const, label: 'By hour', icon: Clock },
  { value: 'person' as const, label: 'By person', icon: Users },
]

/** Per-manager preference in localStorage (the view, and whether the open-spots row is expanded). */
function usePref<T extends string>(key: string, fallback: T): [T, (v: T) => void] {
  const read = () => { try { return (localStorage.getItem(key) as T | null) ?? fallback } catch { return fallback } }
  const [value, setValue] = useState<T>(read)
  useEffect(() => { setValue(read()) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (v: T) => { setValue(v); try { localStorage.setItem(key, v) } catch { /* private mode */ } }
  return [value, set]
}

/** "Sort: Privilege level" for By person: radio items with a one-line description each. */
function SortMenu({ value, onChange }: { value: PersonSort; onChange: (v: PersonSort) => void }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey) }
  }, [open])
  const current = PERSON_SORTS.find((s) => s.value === value)!
  return (
    <div ref={ref} className="relative">
      <Button variant="secondary" size="sm" icon={ArrowDownUp} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        Sort: {current.label}<ChevronDown size={16} aria-hidden className="ml-1" />
      </Button>
      {open && (
        <div role="menu" aria-label="Sort people by" className="absolute right-0 z-30 mt-1 w-72 rounded-md border border-border bg-surface p-1 shadow-lg">
          <p className="m-0 px-3 pb-1 pt-2 text-caption font-semibold uppercase tracking-[0.04em] text-ink-subtle">Sort people by</p>
          {PERSON_SORTS.map((s) => (
            <button
              key={s.value} type="button" role="menuitemradio" aria-checked={s.value === value}
              onClick={() => { onChange(s.value); setOpen(false) }}
              className={`flex w-full items-start gap-2 rounded-md px-3 py-2 text-left hover:bg-surface-subtle ${s.value === value ? 'bg-primary-soft' : ''}`}
            >
              <span className="mt-0.5 w-4 shrink-0">{s.value === value && <Check size={16} aria-hidden className="text-primary" />}</span>
              <span className="min-w-0">
                <span className="block text-body font-medium text-ink">{s.label}</span>
                <span className="block text-caption font-normal text-ink-muted">{s.description}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const menuItem = 'flex w-full items-center gap-2 px-3 py-2 text-left text-body text-ink hover:bg-surface-subtle'

/**
 * The manager's week (/manager/schedule): hours down the side, days across, one outline per shift template
 * holding its people. Open spots with reasons below. Story: Screens / Manager · Schedule builder.
 */
export default function ScheduleBuilder() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const weekParam = params.get('week')
  const weekStart = useMemo(() => getMondayOfWeek(weekParam ? new Date(`${weekParam}T12:00:00`) : new Date()), [weekParam])
  const week = toISODateString(weekStart)
  const weekEnd = addDays(weekStart, 6)
  const setWeek = (d: Date) => setParams((p) => {
    const next = new URLSearchParams(p)
    if (toISODateString(getMondayOfWeek(d)) === toISODateString(getMondayOfWeek(new Date()))) next.delete('week')
    else next.set('week', toISODateString(d))
    return next
  })
  const me = useAuthStore((st) => st.user?.id ?? 'anon')
  const [savedView, saveView] = usePref<ScheduleView>(`shiftkiq:schedule-view:${me}`, 'hour')
  const [openSpotsPref, saveOpenSpots] = usePref<'open' | 'closed'>(`shiftkiq:open-spots:${me}`, 'open')
  const [savedSort, saveSort] = usePref<string>(`shiftkiq:person-sort:${me}`, 'privilege')
  const personSort: PersonSort = isPersonSort(savedSort) ? savedSort : 'privilege'
  const viewParam = params.get('view')
  const view: ScheduleView = viewParam === 'person' || viewParam === 'hour' ? viewParam : savedView
  const setView = (v: ScheduleView) => {
    saveView(v)
    setParams((p) => { const next = new URLSearchParams(p); if (v === 'person') next.set('view', 'person'); else next.delete('view'); return next })
  }
  const nextWeek = addDays(weekStart, 7)

  const [showNames, setShowNames] = useState(false)
  const [preview, setPreview] = useState<AssistantPreview | null>(null)
  const [spot, setSpot] = useState<SpotRef | null>(null)
  const [holiday, setHoliday] = useState<Holiday | null>(null)
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false)
  const [confirmRebuild, setConfirmRebuild] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addFor, setAddFor] = useState<AddPersonShiftTarget | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ['shifts', week, toISODateString(weekEnd)],
    queryFn: () => shiftsApi.list({ week_start: week, week_end: toISODateString(weekEnd) }),
  })
  const { data: templates = [] } = useQuery({ queryKey: ['templates'], queryFn: shiftsApi.listTemplates })
  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: usersApi.list })
  const { data: workerTypes = [] } = useQuery({ queryKey: ['worker-types'], queryFn: workerTypesApi.list })
  const { data: schedules = [] } = useQuery({ queryKey: ['schedules'], queryFn: scheduleApi.list })
  const { data: settings } = useQuery({ queryKey: ['scheduling-settings'], queryFn: rulesApi.getSettings })
  const { data: algorithms = [] } = useQuery({ queryKey: ['algorithms'], queryFn: algorithmApi.listAlgorithms })
  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays-check', week, toISODateString(weekEnd)],
    queryFn: () => holidaysApi.check(week, toISODateString(weekEnd)),
  })
  const { data: openReasons = [] } = useQuery({ queryKey: ['open-reasons', week], queryFn: () => shiftsApi.openReasons(week) })
  const { data: compliance } = useWeekCompliance(week)
  const { data: timeOff = [] } = useQuery({ queryKey: ['time-off', 'all'], queryFn: () => timeOffApi.listAll(), enabled: view === 'person' })

  // A week can have a published schedule and stray drafts (older builds); the published one wins.
  const weekSchedules = schedules.filter((s) => s.week_start === week)
  const schedule = weekSchedules.find((s) => s.status === 'published') ?? weekSchedules.find((s) => s.status === 'draft')
  // A draft week opens as Review a built week (3c) unless the manager chose to edit it in the builder.
  const reviewing = schedule?.status === 'draft' && params.get('mode') !== 'edit'
  const setMode = (edit: boolean) => setParams((p) => { const next = new URLSearchParams(p); if (edit) next.set('mode', 'edit'); else next.delete('mode'); return next })
  const holidayByDate = new Map(holidays.map((h) => [h.date, h]))
  const today = toISODateString(new Date())
  const now = new Date().getHours() + new Date().getMinutes() / 60

  const proposed = useMemo(
    () => (preview ? new Map(preview.changes.map((c) => [c.shift_id, c.to])) : undefined),
    [preview],
  )
  const cal = useMemo(() => buildCalendarWeek(weekStart, shifts, templates, users, {
    today,
    proposed,
    extra: (date) => {
      const h = holidayByDate.get(date)
      return h ? <Badge tone={h.is_closed ? 'danger' : 'warning'} className="mt-1">{h.is_closed ? 'Closed' : h.name}</Badge> : undefined
    },
  }), [weekStart, shifts, templates, users, today, proposed, holidays]) // eslint-disable-line react-hooks/exhaustive-deps
  const byPerson = useMemo(() => view === 'person' ? buildPersonWeek(weekStart, shifts, templates, users, {
    today,
    sort: personSort,
    timeOff: timeOff.filter((r) => r.status !== 'denied'),
    openReasons,
    extra: (date) => {
      const h = holidayByDate.get(date)
      return h ? <Badge tone={h.is_closed ? 'danger' : 'warning'} className="mt-1">{h.is_closed ? 'Closed' : h.name}</Badge> : undefined
    },
  }) : null, [view, weekStart, shifts, templates, users, today, timeOff, openReasons, holidays, personSort]) // eslint-disable-line react-hooks/exhaustive-deps

  usePageHeader(reviewing ? null : {
    title: `Week of ${monthDay(weekStart)}`,
    status: (
      <div className="hidden items-center gap-2 sm:flex">
        <Badge tone={schedule?.status === 'published' ? 'success' : schedule ? 'neutral' : 'neutral'}>
          {schedule?.status === 'published' ? 'Published' : schedule ? 'Draft' : shifts.length ? 'Not published' : 'Not built'}
        </Badge>
        <ComplianceBadge weekStart={week} />
      </div>
    ),
  }, [week, schedule?.status, shifts.length, reviewing])

  const refresh = () => {
    for (const k of ['shifts', 'open-reasons', 'compliance', 'manager-decisions', 'schedules']) qc.invalidateQueries({ queryKey: [k] })
  }
  const offer = useMutation({
    mutationFn: ({ shiftId, userId }: { shiftId: string; userId: string; name: string }) => managerApi.offerShift(shiftId, userId),
    onSuccess: (_, v) => { refresh(); setProblem(null); showToast(`${v.name} assigned`) },
    onError: (e) => setProblem(getApiError(e, "Couldn't assign them")),
  })
  const postAll = useMutation({
    mutationFn: async () => {
      let n = 0
      for (const o of openReasons.filter((r) => r.can_post && !r.is_open_for_pickup)) n += (await managerApi.postShift(o.shift_id)).notified
      return n
    },
    onSuccess: (n) => { refresh(); showToast(`Posted to the team. ${n} notification${n === 1 ? '' : 's'} sent to people who can take them`) },
    onError: (e) => setProblem(getApiError(e, "Couldn't post the open spots")),
  })
  const copyLast = useMutation({
    mutationFn: () => shiftsApi.propagateWeek(week),
    onSuccess: (r) => {
      refresh()
      if (r.propagated) showToast(`Copied ${r.shifts_created} shifts from the week of ${r.source_week}`)
      else setProblem(r.reason ?? 'There was nothing to copy from last week.')
    },
    onError: (e) => setProblem(getApiError(e, "Couldn't copy last week")),
  })
  const fromTemplates = useMutation({
    mutationFn: () => algorithmApi.generateFromTemplates(week),
    onSuccess: (d: { shifts_created: number }) => { refresh(); showToast(`${d.shifts_created} empty shifts added from templates`) },
    onError: (e) => setProblem(getApiError(e, 'No shift templates yet. Set them up in Shift templates first.')),
  })
  const deleteAll = useMutation({
    mutationFn: () => shiftsApi.deleteWeek({ week_start: week, week_end: toISODateString(weekEnd) }),
    onSuccess: (d) => { refresh(); setConfirmDeleteAll(false); showToast(`Deleted ${d.deleted} shift${d.deleted === 1 ? '' : 's'}`) },
    onError: (e) => setProblem(getApiError(e, "Couldn't delete the shifts")),
  })
  const defaultAlgorithm = (algorithms.find((a) => a.default) ?? algorithms[0])?.key ?? 'balanced_hours'
  const build = useMutation({
    mutationFn: (replace_published: boolean) => algorithmApi.run({ week_start: toISODateString(nextWeek), algorithm: defaultAlgorithm, params: {}, replace_published }),
    onSuccess: () => { setConfirmRebuild(false); refresh(); setWeek(nextWeek); showToast(`Week of ${monthDay(nextWeek)} built. Review it, then publish`) },
    onError: (e: unknown) => {
      if ((e as { response?: { status?: number } })?.response?.status === 409) { setConfirmRebuild(true); return }
      setProblem(getApiError(e, "Couldn't build the week. Check you have shift templates and staff set up."))
    },
  })

  if (isLoading) return <PageLoader />

  const thisWeek = week === toISODateString(getMondayOfWeek(new Date()))

  if (reviewing && schedule) {
    return (
      <>
        <ReviewWeek
          weekStart={weekStart} schedule={schedule} onSpot={setSpot}
          onLeave={() => {
            // Back to this week; if the draft is this week, open it in the builder instead.
            if (thisWeek) setMode(true)
            else setWeek(new Date())
            showToast(`Draft for the week of ${monthDay(weekStart)} saved. Publish it when you're ready`)
          }}
          onEdit={() => setMode(true)}
        />
        <SpotDialog spot={spot} shifts={shifts} users={users} weekStart={week} onClose={() => setSpot(null)} />
      </>
    )
  }

  const onWorkerClick = (d: number, b: number, w: number) => setSpot(cal.refs[d]?.[b]?.[w] ?? null)
  const onWorkerDrop = (from: WorkerRef, to: WorkerRef) => {
    const source = cal.refs[from.day]?.[from.block]?.[from.worker]
    const target = cal.refs[to.day]?.[to.block]?.[to.worker]
    if (!source?.userId || !target) return
    const name = users.find((u) => u.id === source.userId)?.full_name ?? 'They'
    offer.mutate({ shiftId: target.shiftId, userId: source.userId, name })
  }

  const onPersonShiftClick = (p: number, d: number, c: number) => {
    const ref = byPerson?.refs[p]?.[d]?.[c]
    if (!ref) return
    if (ref.kind === 'suggested') {
      offer.mutate({ shiftId: ref.shift.id, userId: ref.userId!, name: byPerson!.users[p]!.full_name })
      return
    }
    setSpot(ref.kind === 'callout'
      ? { shiftId: ref.shift.id, kind: 'callout', userId: ref.shift.original_worker_id, shift: ref.shift }
      : { shiftId: ref.shift.id, kind: 'assigned', userId: ref.shift.assigned_to, shift: ref.shift })
  }
  const onPersonOpenClick = (d: number, c: number) => {
    const ref = byPerson?.openRefs[d]?.[c]
    if (ref) setSpot({ shiftId: ref.shift.id, kind: ref.shift.assigned_to ? 'extra' : 'open', userId: null, shift: ref.shift })
  }

  const budget = settings?.weekly_hours_budget
  const hours = shifts.filter((s) => s.assigned_to).reduce((n, s) => n + (s.duration_hours || 0), 0)
  const notes = [...(compliance?.overtime ?? []), ...(compliance?.warnings ?? [])]
  const openCount = openReasons.reduce((n, r) => n + r.open_count, 0)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
        <Button variant="secondary" size="sm" iconOnly icon={ChevronLeft} aria-label="Previous week" onClick={() => setWeek(addDays(weekStart, -7))} />
        <Button variant="secondary" size="sm" disabled={thisWeek} onClick={() => setWeek(new Date())}>This week</Button>
        <Button variant="secondary" size="sm" iconOnly icon={ChevronRight} aria-label="Next week" onClick={() => setWeek(nextWeek)} />
        <span className="ml-2 whitespace-nowrap font-semibold">{monthDay(weekStart)} – {weekEnd.getMonth() === weekStart.getMonth() ? weekEnd.getDate() : monthDay(weekEnd)}, {weekEnd.getFullYear()}</span>
        <span className="ml-2 hidden min-w-0 truncate text-small text-ink-subtle xl:inline">
          {cal.filled} of {cal.spots} spots filled · {Math.round(hours)}{budget ? ` of ${budget}` : ''} h
        </span>
        <span className="flex-1" />
        <MoreMenu>
          {(close) => (
            <>
              <button role="menuitem" className={menuItem} onClick={() => { close(); fromTemplates.mutate() }}><FileText size={16} aria-hidden /> Add empty shifts from templates</button>
              <button role="menuitem" className={menuItem} onClick={() => { close(); setAdding(true) }}><Plus size={16} aria-hidden /> Add a shift by hand</button>
              <div className="my-1 border-t border-border" />
              <button role="menuitem" className={`${menuItem} text-danger`} onClick={() => { close(); setConfirmDeleteAll(true) }}><Trash2 size={16} aria-hidden /> Delete all shifts this week</button>
            </>
          )}
        </MoreMenu>
        <Button variant="secondary" size="sm" icon={Copy} loading={copyLast.isPending} onClick={() => copyLast.mutate()}>Copy last week</Button>
        <Button size="sm" icon={Sparkles} loading={build.isPending} onClick={() => build.mutate(false)}>{build.isPending ? 'Building…' : 'Build next week'}</Button>
      </div>

      {problem && <Callout tone="danger" title="Nothing was changed">{problem}</Callout>}

      {schedule?.status === 'draft' && (
        <Callout tone="info" title="This week is a draft">
          <span className="flex flex-wrap items-center gap-3">
            Your team can't see it until you publish.
            <Button size="sm" variant="secondary" onClick={() => setMode(false)}>Review and publish</Button>
          </span>
        </Callout>
      )}

      {holidays.map((h) => (
        <Callout key={h.id} tone="warning" title={`${h.name} is on ${new Date(`${h.date}T12:00:00`).toLocaleDateString('en-CA', { weekday: 'long' })}`}>
          <span className="flex flex-wrap items-center gap-3">
            {h.is_closed ? 'You\'re closed that day.' : h.custom_open_time ? `Open ${h.custom_open_time} – ${h.custom_close_time}.` : 'Decide whether you\'re open.'}
            <Button size="sm" variant="secondary" onClick={() => setHoliday(h)}>Set hours</Button>
          </span>
        </Callout>
      ))}

      <AssistantPanel weekStart={week} onPreview={setPreview} />

      {templates.length === 0 && shifts.length === 0 ? (
        <Callout tone="info" title="Set up shift templates first">
          The schedule is built from your shift templates (Opening, Mid, Close…). Add them in Shift templates, then build the week.
        </Callout>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl label="Schedule view" options={VIEWS} value={view} onChange={setView} />
            <span className="flex-1" />
            {view === 'hour'
              ? <span className="hidden md:inline"><ShowNamesSwitch on={showNames} onChange={setShowNames} /></span>
              : (
                <>
                  <span className="text-small text-ink-subtle">{byPerson?.people.length ?? 0} people</span>
                  <SortMenu value={personSort} onChange={saveSort} />
                </>
              )}
          </div>
          {view === 'person' && byPerson ? (
            <div>
              <PersonSchedule
                days={byPerson.days} people={byPerson.people} openSpots={byPerson.openSpots} budget={budget}
                openExpanded={openSpotsPref === 'open'} onOpenExpandedChange={(o) => saveOpenSpots(o ? 'open' : 'closed')}
                onShiftClick={onPersonShiftClick} onOpenClick={onPersonOpenClick}
                onEmptyClick={(p, d) => setAddFor({ user: byPerson.users[p]!, date: addDays(weekStart, d), dayIndex: d })}
              />
              <PersonScheduleLegend className="mt-3" />
              <p className="m-0 mt-2 text-caption font-normal text-ink-subtle">Click an empty day to add a shift for that person. Rules are checked before it's saved.</p>
            </div>
          ) : (
            <div>
              <WeekCalendar days={cal.days} now={now} showNames={showNames} onWorkerClick={onWorkerClick} onWorkerDrop={onWorkerDrop} />
              <div className="mt-3 flex flex-wrap items-center gap-4">
                <ScheduleCalendarLegend />
                <span className="hidden text-caption font-normal text-ink-subtle md:inline">Drag a person onto a spot to assign. Rules are checked on drop.</span>
              </div>
            </div>
          )}
        </div>
      )}

      {(openReasons.length > 0 || notes.length > 0) && (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-3">
          {openReasons.length > 0 && (
            <Card className={notes.length ? 'xl:col-span-2' : 'xl:col-span-3'}>
              <CardHeader
                title={`${openCount} open spot${openCount === 1 ? '' : 's'}`}
                actions={openReasons.some((r) => r.can_post && !r.is_open_for_pickup) ? <Button variant="secondary" size="sm" loading={postAll.isPending} onClick={() => postAll.mutate()}>Post all to team</Button> : <Badge tone="info">Posted to the team</Badge>}
              />
              <div className="grid grid-cols-1 md:grid-cols-2">
                {openReasons.map((o) => (
                  <div key={o.shift_id} className="flex flex-col gap-1.5 border-b border-border px-5 py-3.5 md:odd:border-r">
                    <div className="flex items-center gap-2 font-semibold"><RoleDot color={o.role_color} />{o.title}{o.open_count > 1 && <Badge tone="warning" dot={false}>{o.open_count} open</Badge>}</div>
                    <p className="m-0 text-small text-ink-muted">{o.reason}</p>
                    {o.suggestion && (
                      <div className="flex items-center gap-2">
                        <Button size="sm" loading={offer.isPending && offer.variables?.shiftId === o.shift_id}
                          onClick={() => offer.mutate({ shiftId: o.shift_id, userId: o.suggestion!.worker_id, name: o.suggestion!.label.replace('Offer to ', '') })}>
                          {o.suggestion.label}
                        </Button>
                        <span className="text-caption font-normal text-ink-subtle">{o.suggestion.note}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}
          {notes.length > 0 && (
            <Callout tone="warning" title={`${notes.length} thing${notes.length === 1 ? '' : 's'} to know`}>
              {notes.slice(0, 4).map((n, i) => <span key={i} className="block">{n.message}</span>)}
            </Callout>
          )}
        </div>
      )}

      <SpotDialog spot={spot} shifts={shifts} users={users} weekStart={week} onClose={() => setSpot(null)} />
      <HolidayDialog holiday={holiday} shifts={shifts} onClose={() => setHoliday(null)} />
      <AddPersonShiftDialog target={addFor} shifts={shifts} templates={templates} workerTypes={workerTypes} onClose={() => setAddFor(null)} onAdded={refresh} />
      <AddShiftDialog open={adding} weekStart={weekStart} workerTypes={workerTypes} onClose={() => setAdding(false)} onAdded={refresh} />

      <Modal
        open={confirmDeleteAll}
        onClose={() => setConfirmDeleteAll(false)}
        title="Delete every shift this week?"
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmDeleteAll(false)}>Keep shifts</Button>
          <Button variant="danger" icon={Trash2} loading={deleteAll.isPending} onClick={() => deleteAll.mutate()}>Delete {shifts.length} shifts</Button>
        </>}
      >
        <p className="m-0">All {shifts.length} shifts for {monthDay(weekStart)} – {monthDay(weekEnd)} are removed, including who's working them. This can't be undone.</p>
      </Modal>

      <Modal
        open={confirmRebuild}
        onClose={() => setConfirmRebuild(false)}
        title={`Rebuild the published week of ${monthDay(nextWeek)}?`}
        footer={<>
          <Button variant="secondary" onClick={() => setConfirmRebuild(false)}>Keep it</Button>
          <Button loading={build.isPending} onClick={() => build.mutate(true)}>Rebuild week</Button>
        </>}
      >
        <p className="m-0">Your team can already see that week. Rebuilding changes their shifts; hand-made shifts, swaps and clocked shifts are kept.</p>
      </Modal>
    </div>
  )
}
