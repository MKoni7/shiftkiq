import { DAY_NAMES } from './utils'
import { parseTime, validateDayTemplates, type ShiftTemplateRange } from '../ui'
import type { ShiftTemplate } from '../types'
import type { StoreHours } from '../api/schedule'

// Shift templates on the same day run back to back and never overlap. The rule and its wording come from
// validateDayTemplates() in ui/lib/templates.ts; the server (services/template_rules.py) uses the same logic.

export const OVERLAP_PREFIX = "Overlapping shifts aren't allowed."

export function toRange(t: Pick<ShiftTemplate, 'name' | 'start_time' | 'end_time'> & { id?: string }): ShiftTemplateRange {
  return { id: t.id, name: t.name, start: parseTime(t.start_time), end: parseTime(t.end_time, true) }
}

export function dayTemplates(templates: ShiftTemplate[], day: number, excludeId?: string): ShiftTemplate[] {
  return templates
    .filter((t) => t.day_of_week === day && t.id !== excludeId)
    .sort((a, b) => a.start_time.localeCompare(b.start_time))
}

/** validateDayTemplates() with the "Overlapping shifts aren't allowed." lead-in on overlap sentences. */
function validate(ranges: ShiftTemplateRange[]): string[] {
  return validateDayTemplates(ranges).map((m) => (m.includes(' starts at ') ? `${OVERLAP_PREFIX} ${m}` : m))
}

/** Problems a new or edited template would introduce on `day` (problems already there aren't repeated). */
export function newProblems(
  templates: ShiftTemplate[], day: number,
  candidate: { name: string; start_time: string; end_time: string }, excludeId?: string,
): string[] {
  if (!candidate.start_time || !candidate.end_time) return []
  const others = dayTemplates(templates, day, excludeId).map(toRange)
  const before = new Set(validate(others))
  return validate([...others, toRange({ ...candidate, name: candidate.name.trim() || 'This shift' })]).filter((m) => !before.has(m))
}

/** Problems already saved on each day (templates from before the rule), and which templates are involved. */
export function savedProblems(templates: ShiftTemplate[]): { byDay: Record<number, string[]>; involved: Set<string> } {
  const byDay: Record<number, string[]> = {}
  const involved = new Set<string>()
  for (let day = 0; day < 7; day++) {
    const list = dayTemplates(templates, day)
    const all = validate(list.map(toRange))
    if (!all.length) continue
    byDay[day] = all
    for (const t of list) {
      const without = validate(list.filter((o) => o.id !== t.id).map(toRange))
      if (without.length < all.length) involved.add(t.id)
    }
  }
  return { byDay, involved }
}

/** Where a new template on `day` should start: when the day's last template ends (or 09:00 for an empty day). */
export function suggestedStart(templates: ShiftTemplate[], day: number): string {
  const list = dayTemplates(templates, day)
  const last = list[list.length - 1]
  if (!last) return '09:00'
  const end = last.end_time.slice(0, 5)
  return end === '00:00' ? '09:00' : end
}

export interface CoverageGap {
  day: number
  start: string
  end: string
}

const DAY_MINUTES = 24 * 60
const WEEK_MINUTES = 7 * DAY_MINUTES

function minutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
function clock(weekMinute: number): string {
  const m = ((weekMinute % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
/** Minutes from Monday 00:00. An end at or before the start runs past midnight. */
function weekSpan(day: number, start: string, end: string): [number, number] {
  const s = day * DAY_MINUTES + minutes(start)
  let e = day * DAY_MINUTES + minutes(end)
  if (e <= s) e += DAY_MINUTES
  return [s, e]
}

/** Stretches of each day's store hours that no shift template covers. Closed or unset days have none. */
export function coverageGaps(templates: ShiftTemplate[], hours: StoreHours | undefined): CoverageGap[] {
  if (!hours) return []
  const spans = templates.flatMap((t) => {
    const [s, e] = weekSpan(t.day_of_week, t.start_time, t.end_time)
    return [-WEEK_MINUTES, 0, WEEK_MINUTES].map((shift) => [s + shift, e + shift] as [number, number])
  }).sort((a, b) => a[0] - b[0])

  const gaps: CoverageGap[] = []
  for (let day = 0; day < 7; day++) {
    const h = hours[String(day)]
    if (!h || h.closed || !h.open || !h.close) continue
    const [open, close] = weekSpan(day, h.open, h.close)
    let cursor = open
    for (const [s, e] of spans) {
      if (e <= cursor || s >= close) continue
      if (s > cursor) gaps.push({ day, start: clock(cursor), end: clock(s) })
      cursor = Math.max(cursor, e)
      if (cursor >= close) break
    }
    if (cursor < close) gaps.push({ day, start: clock(cursor), end: clock(close) })
  }
  return gaps
}

export const dayName = (day: number) => DAY_NAMES[day]
