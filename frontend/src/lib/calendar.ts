import { parseTime, type CalendarDay, type CalendarWorker, type ShiftTemplateRange } from '../ui'
import type { Shift, ShiftTemplate, User } from '../types'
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
