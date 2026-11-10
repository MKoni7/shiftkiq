import type { HoursRow } from '../ui'
import type { Shift, User } from '../types'
import { lastWeekKey, shortName, type CalendarWeek } from './calendar'

/** The overtime line (Ontario ESA): hours past 44 in a week. */
export const OVERTIME_LINE = 44

/**
 * Who worked which outline last week, as `lastWeekKey(day, template, person)` keys, read from last week's
 * calendar so hand-made shifts land in the same block they would this week. Null when last week had nobody
 * scheduled (then there's nothing to compare and no one is marked "New").
 */
export function lastWeekKeys(lastWeek: CalendarWeek): Set<string> | null {
  const keys = new Set<string>()
  lastWeek.refs.forEach((day, d) => day.forEach((block, b) => block.forEach((ref) => {
    if (ref.kind === 'assigned' && ref.userId) keys.add(lastWeekKey(d, lastWeek.days[d].blocks[b].template.id ?? '', ref.userId))
  })))
  return keys.size ? keys : null
}

/** People shown dashed as "New" (different from last week). */
export function countChanges(week: CalendarWeek): number {
  return week.days.reduce((n, d) => n + d.blocks.reduce((m, b) => m + b.workers.filter((w) => w.state === 'proposed').length, 0), 0)
}

export interface ReviewHours {
  rows: HoursRow[]
  /** One plain sentence about fairness and overtime. */
  summary: string
  /** Distinct people with at least one shift this week (they get their schedule on publish). */
  people: number
}

const h = (n: number) => Math.round(n * 10) / 10

/** Scheduled hours per person against their `max_hours_per_week` (IMPLEMENTATION.md 3c). */
export function reviewHours(shifts: Shift[], users: User[]): ReviewHours {
  const byUser = new Map<string, number>()
  for (const s of shifts) {
    if (!s.assigned_to || s.status === 'cancelled') continue
    byUser.set(s.assigned_to, (byUser.get(s.assigned_to) ?? 0) + (s.duration_hours || 0))
  }
  const people = users
    .filter((u) => byUser.has(u.id))
    .map((u) => ({ user: u, hours: h(byUser.get(u.id)!) }))
    .sort((a, b) => a.user.full_name.localeCompare(b.user.full_name))
  const rows = people.map(({ user, hours }) => ({ name: shortName(user.full_name), scheduled: hours, target: user.max_hours_per_week || 40 }))

  const overtime = people.filter((p) => p.hours > OVERTIME_LINE)
  const overMax = people.filter((p) => p.hours > (p.user.max_hours_per_week || 40))
  const underMin = people.filter((p) => p.user.min_hours_per_week > 0 && p.hours < p.user.min_hours_per_week)
  const names = (list: typeof people) =>
    list.length <= 2 ? list.map((p) => shortName(p.user.full_name)).join(' and ') : `${list.length} people`
  const parts: string[] = []
  if (!people.length) parts.push('Nobody is scheduled yet.')
  else if (!overMax.length && !underMin.length) {
    const room = people.map((p) => ({ p, gap: (p.user.max_hours_per_week || 40) - p.hours })).sort((a, b) => b.gap - a.gap)
    const most = room[0]!
    parts.push(most.gap <= 4
      ? `Everyone is within ${Math.ceil(most.gap)} h of their target.`
      : `Everyone is at or under their target. ${shortName(most.p.user.full_name)} has the most room (${h(most.gap)} h).`)
  } else {
    if (overMax.length) parts.push(`${names(overMax)} ${overMax.length === 1 ? 'is' : 'are'} past their maximum.`)
    if (underMin.length) parts.push(`${names(underMin)} ${underMin.length === 1 ? 'is' : 'are'} under their minimum.`)
  }
  if (people.length) {
    parts.push(overtime.length
      ? `${names(overtime)} ${overtime.length === 1 ? 'goes' : 'go'} past ${OVERTIME_LINE} h (overtime).`
      : `Nobody is past ${OVERTIME_LINE} h.`)
  }
  return { rows, summary: parts.join(' '), people: people.length }
}
