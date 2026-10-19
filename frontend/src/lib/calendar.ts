import {
  parseTime, type CalendarDay, type CalendarWorker, type PersonShift, type PersonScheduleDay, type SchedulePerson, type ShiftTemplateRange,
} from '../ui'
import type { OpenSpotReason } from '../api/shifts'
import type { Shift, ShiftTemplate, TimeOffRequest, User } from '../types'
import { toISODateString } from './utils'

/** What one person/spot chip in the calendar stands for, so clicks and drops can act on the right shift. */
export interface SpotRef {
  /** The shift row to act on (for an extra position on a multi-person shift: the shift to add a person to). */
  shiftId: string
  kind: 'assigned' | 'open' | 'extra' | 'callout'
  userId: string | null
  shift: Shift
}

export interface CalendarWeek {
  days: CalendarDay[]
  /** refs[day][block][worker] mirrors days[day].blocks[block].workers[worker]. */
  refs: SpotRef[][][]
  spots: number
  filled: number
  open: number
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** "Sarah Khan" → "Sarah K." */
export function shortName(full: string | null | undefined): string {
  if (!full) return ''
  const [first, ...rest] = full.trim().split(/\s+/)
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first
}

export interface BuildOptions {
  /** Assistant preview or algorithm changes: shift id → new person's name (or null = left open). */
  proposed?: Map<string, string | null>
  /** Review: shift keys present last week as `${dayIndex}|${template}|${userId}`; anyone else is "New". */
  lastWeek?: Set<string>
  /** Extra content under each day's date (e.g. a holiday badge). */
  extra?: (date: string) => CalendarDay['extra']
  today?: string
}

export function lastWeekKey(dayIndex: number, templateKey: string, userId: string | null) {
  return `${dayIndex}|${templateKey}|${userId ?? ''}`
}

/**
 * Turn a week of shifts into ScheduleCalendar days (IMPLEMENTATION.md 3b):
 * each day's templates become outlines; each shift goes in its template's block (or, made by hand,
 * the block whose hours contain its start); one chip per filled or required spot.
 */
export function buildCalendarWeek(
  weekStart: Date, shifts: Shift[], templates: ShiftTemplate[], users: User[], opts: BuildOptions = {},
): CalendarWeek {
  const names = new Map(users.map((u) => [u.id, u.full_name]))
  const templateIds = new Set(templates.map((t) => t.id))
  const days: CalendarDay[] = []
  const refs: SpotRef[][][] = []
  let spots = 0
  let filled = 0
  let open = 0

  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart)
    date.setDate(weekStart.getDate() + i)
    const iso = toISODateString(date)
    const dayShifts = shifts.filter((s) => s.date === iso && s.status !== 'cancelled')

    // Outlines: this weekday's templates, back to back.
    const blocks: Array<{ template: ShiftTemplateRange; key: string; shifts: Shift[] }> = templates
      .filter((t) => t.day_of_week === i)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
      .map((t) => ({ template: { id: t.id, name: t.name, start: parseTime(t.start_time), end: parseTime(t.end_time, true) }, key: t.id, shifts: [] }))

    for (const s of dayShifts) {
      let block = s.template_id && templateIds.has(s.template_id) ? blocks.find((b) => b.key === s.template_id) : undefined
      if (!block) {
        const start = parseTime(s.start_time)
        block = blocks.find((b) => start >= b.template.start && start < b.template.end)
      }
      if (!block) {
        // Made by hand outside every template: its own outline.
        const key = `hand:${s.title}:${s.start_time}:${s.end_time}`
        block = blocks.find((b) => b.key === key)
        if (!block) {
          block = { template: { id: key, name: s.title, start: parseTime(s.start_time), end: parseTime(s.end_time, true) }, key, shifts: [] }
          blocks.push(block)
        }
      }
      block.shifts.push(s)
    }
    blocks.sort((a, b) => a.template.start - b.template.start)

    const dayRefs: SpotRef[][] = []
    const calBlocks = blocks.map((b) => {
      const workers: CalendarWorker[] = []
      const blockRefs: SpotRef[] = []
      // Same role and hours within the block = one group; required_count can ask for more people than rows.
      const groups = new Map<string, Shift[]>()
      for (const s of b.shifts) {
        const k = `${s.worker_type_id}|${s.start_time}|${s.end_time}`
        groups.set(k, [...(groups.get(k) ?? []), s])
      }
      for (const group of groups.values()) {
        const primary = group.reduce((a, c) => (c.required_count > a.required_count ? c : a), group[0])
        const role = primary.worker_type_name ?? primary.title
        const color = primary.worker_type_color
        const needed = Math.max(primary.required_count, group.length)
        let used = 0
        for (const s of group) {
          used++
          const proposed = opts.proposed?.has(s.id)
          if (s.call_out_reason && s.original_worker_id) {
            workers.push({ id: `${s.id}:out`, role, roleColor: color, name: shortName(names.get(s.original_worker_id)), state: 'callout' })
            blockRefs.push({ shiftId: s.id, kind: 'callout', userId: s.original_worker_id, shift: s })
          }
          if (proposed) {
            const who = opts.proposed!.get(s.id)
            workers.push(who ? { id: s.id, role, roleColor: color, name: shortName(who), state: 'proposed' } : { id: s.id, role, roleColor: color, state: 'open' })
            blockRefs.push({ shiftId: s.id, kind: who ? 'assigned' : 'open', userId: s.assigned_to, shift: s })
            if (who) filled++
            else open++
          } else if (s.assigned_to) {
            const isNew = opts.lastWeek && !opts.lastWeek.has(lastWeekKey(i, b.key, s.assigned_to))
            workers.push({
              id: s.id, role, roleColor: color, name: shortName(s.assigned_worker_name ?? names.get(s.assigned_to)),
              state: s.call_out_reason ? 'cover' : isNew ? 'proposed' : 'assigned',
            })
            blockRefs.push({ shiftId: s.id, kind: 'assigned', userId: s.assigned_to, shift: s })
            filled++
          } else {
            workers.push({ id: s.id, role, roleColor: color, state: 'open' })
            blockRefs.push({ shiftId: s.id, kind: 'open', userId: null, shift: s })
            open++
          }
        }
        for (; used < needed; used++) {
          workers.push({ id: `${primary.id}:${used}`, role, roleColor: color, state: 'open' })
          blockRefs.push({ shiftId: primary.id, kind: 'extra', userId: null, shift: primary })
          open++
        }
        spots += needed
      }
      dayRefs.push(blockRefs)
      return { template: b.template, workers }
    })

    days.push({
      label: DAY_LABELS[i],
      date: date.getDate(),
      isToday: opts.today === iso,
      extra: opts.extra?.(iso),
      blocks: calBlocks,
    })
    refs.push(dayRefs)
  }
  return { days, refs, spots, filled, open }
}

/**
 * Pixels per hour so the busiest outline fits its people (ScheduleCalendar's default is 40, which suits
 * 6-8 hour templates; short templates with several people need more). Header ~48px, each person ~46px.
 */
export function fitHourHeight(days: CalendarDay[], min = 40, max = 120): number {
  let need = min
  for (const d of days) {
    for (const b of d.blocks) {
      const hours = Math.max(0.5, b.template.end - b.template.start)
      need = Math.max(need, (52 + b.workers.length * 46) / hours)
    }
  }
  return Math.min(max, Math.ceil(need))
}

/** What a chip in Schedule · By person stands for. */
export interface PersonSpotRef {
  shift: Shift
  kind: 'assigned' | 'callout' | 'suggested' | 'open'
  /** The suggested person (kind 'suggested'). */
  userId?: string
}

export interface PersonWeek {
  days: PersonScheduleDay[]
  people: SchedulePerson[]
  /** User behind each row. */
  users: User[]
  openSpots: PersonShift[][]
  /** refs[person][day][chip] and openRefs[day][chip] mirror the chips. */
  refs: PersonSpotRef[][][]
  openRefs: PersonSpotRef[][]
}

export type PersonSort = 'privilege' | 'first' | 'last' | 'most-hours' | 'fewest-hours' | 'seniority'

export const PERSON_SORTS: { value: PersonSort; label: string; description: string }[] = [
  { value: 'privilege', label: 'Privilege level', description: 'Managers, supervisors and leads first, then A–Z' },
  { value: 'first', label: 'First name (A–Z)', description: 'Alphabetical by first name' },
  { value: 'last', label: 'Last name (A–Z)', description: 'Alphabetical by last name' },
  { value: 'most-hours', label: 'Most hours this week', description: 'Busiest first, to spot overtime risk' },
  { value: 'fewest-hours', label: 'Fewest hours this week', description: 'Who has room for more shifts' },
  { value: 'seniority', label: 'Seniority', description: 'Longest-serving first, by hire date' },
]

export const isPersonSort = (v: string | null | undefined): v is PersonSort => PERSON_SORTS.some((s) => s.value === v)

/** Privilege level of a person: managers without a custom role first, then by custom role rank, everyone else is Staff. */
function privilegeOf(u: User): { rank: number; key: string; label: string } {
  const cr = u.custom_role
  if (cr && cr.name.toLowerCase() !== 'staff') return { rank: cr.rank, key: cr.id, label: cr.name }
  if (u.role === 'owner' || u.role === 'admin' || u.role === 'manager') return { rank: -Infinity, key: 'managers', label: 'Managers' }
  return { rank: Infinity, key: 'staff', label: 'Staff' }
}

const pluralLabel = (label: string, n: number) => (n > 1 && !/s$/i.test(label) && label !== 'Staff' ? `${label}s` : label)

export interface PersonWeekOptions {
  /** Row order; privilege level (with group dividers) when left out. */
  sort?: PersonSort
  today?: string
  extra?: (date: string) => PersonScheduleDay['extra']
  /** Approved and pending time off overlapping the week. */
  timeOff?: TimeOffRequest[]
  /** Open-spot reasons; each suggestion shows as a "Suggested" chip on that person's row. */
  openReasons?: OpenSpotReason[]
}

/**
 * Turn a week of shifts into PersonSchedule rows (Schedule · By person): one row per schedulable person, sorted by `opts.sort`
 * (name breaks ties); each chip's role is the shift's worker type. Open spots (including extra positions on multi-person shifts)
 * go in the open-spots row.
 */
export function buildPersonWeek(
  weekStart: Date, shifts: Shift[], templates: ShiftTemplate[], users: User[], opts: PersonWeekOptions = {},
): PersonWeek {
  const templateNames = new Map(templates.map((t) => [t.id, t.name]))
  const dates = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(weekStart.getDate() + i); return d })
  const isoDates = dates.map(toISODateString)
  const sort = opts.sort ?? 'privilege'
  const hours = new Map<string, number>()
  for (const s of shifts) {
    if (s.status === 'cancelled' || !s.assigned_to || !isoDates.includes(s.date)) continue
    hours.set(s.assigned_to, (hours.get(s.assigned_to) ?? 0) + Math.max(0, parseTime(s.end_time, true) - parseTime(s.start_time)))
  }
  const byName = (a: User, b: User) => a.full_name.localeCompare(b.full_name)
  const h = (u: User) => hours.get(u.id) ?? 0
  const COMPARE: Record<PersonSort, (a: User, b: User) => number> = {
    privilege: (a, b) => {
      const [x, y] = [privilegeOf(a), privilegeOf(b)]
      return x.rank === y.rank ? 0 : x.rank < y.rank ? -1 : 1
    },
    first: (a, b) => a.first_name.localeCompare(b.first_name) || a.last_name.localeCompare(b.last_name),
    last: (a, b) => a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name),
    'most-hours': (a, b) => h(b) - h(a),
    'fewest-hours': (a, b) => h(a) - h(b),
    seniority: (a, b) => (a.seniority_date ?? '9999').localeCompare(b.seniority_date ?? '9999'),
  }
  const people = users
    .filter((u) => u.is_active && u.is_schedulable)
    .sort((a, b) => COMPARE[sort](a, b) || byName(a, b))
  const groupCount = new Map<string, number>()
  if (sort === 'privilege') for (const u of people) groupCount.set(privilegeOf(u).key, (groupCount.get(privilegeOf(u).key) ?? 0) + 1)
  const row = new Map(people.map((u, i) => [u.id, i]))

  const chip = (s: Shift, state: PersonShift['state']): PersonShift => ({
    id: `${s.id}:${state}`,
    role: s.worker_type_name ?? s.title,
    roleColor: s.worker_type_color,
    template: (s.template_id && templateNames.get(s.template_id)) || s.title,
    start: parseTime(s.start_time),
    end: parseTime(s.end_time, true),
    state,
  })
  const inRange = (r: TimeOffRequest, iso: string) => r.start_date <= iso && iso <= r.end_date
  const timeOff = opts.timeOff ?? []

  const rows: SchedulePerson[] = people.map((u) => ({
    id: u.id,
    name: u.full_name,
    group: sort === 'privilege' ? pluralLabel(privilegeOf(u).label, groupCount.get(privilegeOf(u).key) ?? 1) : null,
    privilege: u.custom_role && u.custom_role.name.toLowerCase() !== 'staff' ? u.custom_role.name : null,
    roles: u.worker_type_names?.length ? u.worker_type_names : u.worker_type_name ? [u.worker_type_name] : [],
    maxHours: u.max_hours_per_week,
    days: isoDates.map((iso) => ({
      shifts: [],
      status: timeOff.some((r) => r.worker_id === u.id && r.status === 'approved' && inRange(r, iso)) ? 'time-off' as const : undefined,
    })),
  }))
  const refs: PersonSpotRef[][][] = people.map(() => isoDates.map(() => []))
  const openSpots: PersonShift[][] = isoDates.map(() => [])
  const openRefs: PersonSpotRef[][] = isoDates.map(() => [])
  const put = (p: number, d: number, c: PersonShift, ref: PersonSpotRef) => {
    rows[p]!.days[d]!.shifts.push(c)
    refs[p]![d]!.push(ref)
  }

  const live = shifts.filter((s) => s.status !== 'cancelled').sort((a, b) => a.start_time.localeCompare(b.start_time))
  for (const s of live) {
    const d = isoDates.indexOf(s.date)
    if (d < 0) continue
    if (s.call_out_reason && s.original_worker_id && row.has(s.original_worker_id)) {
      put(row.get(s.original_worker_id)!, d, chip(s, 'callout'), { shift: s, kind: 'callout' })
    }
    if (s.assigned_to && row.has(s.assigned_to)) {
      const askedOff = timeOff.some((r) => r.worker_id === s.assigned_to && r.status === 'pending' && inRange(r, s.date))
      put(row.get(s.assigned_to)!, d, chip(s, s.call_out_reason ? 'cover' : askedOff ? 'asked-off' : 'assigned'), { shift: s, kind: 'assigned' })
    } else if (!s.assigned_to) {
      openSpots[d]!.push(chip(s, 'open'))
      openRefs[d]!.push({ shift: s, kind: 'open' })
    }
  }
  // Extra positions on multi-person shifts (same role and hours on a day = one group).
  const groups = new Map<string, Shift[]>()
  for (const s of live) {
    const k = `${s.date}|${s.worker_type_id}|${s.start_time}|${s.end_time}`
    groups.set(k, [...(groups.get(k) ?? []), s])
  }
  for (const group of groups.values()) {
    const primary = group.reduce((a, c) => (c.required_count > a.required_count ? c : a), group[0])
    const d = isoDates.indexOf(primary.date)
    if (d < 0) continue
    for (let n = group.length; n < primary.required_count; n++) {
      openSpots[d]!.push({ ...chip(primary, 'open'), id: `${primary.id}:${n}` })
      openRefs[d]!.push({ shift: primary, kind: 'open' })
    }
  }
  for (const o of opts.openReasons ?? []) {
    const s = live.find((x) => x.id === o.shift_id)
    const p = o.suggestion && row.get(o.suggestion.worker_id)
    const d = isoDates.indexOf(o.date)
    if (!s || p === undefined || p === null || d < 0) continue
    put(p, d, chip(s, 'proposed'), { shift: s, kind: 'suggested', userId: o.suggestion!.worker_id })
  }

  return {
    days: dates.map((date, i) => ({ label: DAY_LABELS[i]!, date: date.getDate(), isToday: opts.today === isoDates[i], extra: opts.extra?.(isoDates[i]!) })),
    people: rows,
    users: people,
    openSpots,
    openRefs,
    refs,
  }
}
