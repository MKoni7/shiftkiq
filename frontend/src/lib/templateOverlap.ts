import { DAY_NAMES } from './utils'
import type { ShiftTemplate } from '../types'
import type { StoreHours } from '../api/schedule'

// Mirrors _ensure_no_template_overlap in backend/app/routers/shifts.py: templates may touch
// (one starts when the previous ends) but never overlap, including past midnight.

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

/** Why a template at this day/time would clash with an existing one, or null if it fits. */
export function templateOverlap(
  templates: ShiftTemplate[], day: number, start: string, end: string, excludeId?: string,
): string | null {
  const [s, e] = weekSpan(day, start, end)
  for (const other of templates) {
    if (other.id === excludeId) continue
    const [os, oe] = weekSpan(other.day_of_week, other.start_time, other.end_time)
    for (const shift of [-WEEK_MINUTES, 0, WEEK_MINUTES]) {
      if (s < oe + shift && os + shift < e) {
        const fix = os + shift <= s
          ? `start it at ${other.end_time.slice(0, 5)} or later`
          : `end it by ${other.start_time.slice(0, 5)}`
        return `Overlapping shifts aren't allowed. This shift would overlap '${other.name}' on `
          + `${DAY_NAMES[other.day_of_week]} (${other.start_time.slice(0, 5)}–${other.end_time.slice(0, 5)}), so ${fix}.`
      }
    }
  }
  return null
}

export interface CoverageGap {
  day: number
  start: string
  end: string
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
