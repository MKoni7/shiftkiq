import { DAY_NAMES } from './utils'
import type { ShiftTemplate } from '../types'

// Mirrors _ensure_no_template_overlap in backend/app/routers/shifts.py: templates may touch
// (one starts when the previous ends) but never overlap, including past midnight.

const WEEK_MINUTES = 7 * 24 * 60

function minutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

/** Minutes from Monday 00:00. An end at or before the start runs past midnight. */
function weekSpan(day: number, start: string, end: string): [number, number] {
  const s = day * 1440 + minutes(start)
  let e = day * 1440 + minutes(end)
  if (e <= s) e += 1440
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
          ? `start at ${other.end_time.slice(0, 5)} or later`
          : `end by ${other.start_time.slice(0, 5)}`
        return `Overlaps '${other.name}' on ${DAY_NAMES[other.day_of_week]} `
          + `(${other.start_time.slice(0, 5)}–${other.end_time.slice(0, 5)}). Shift templates can't overlap, so ${fix}.`
      }
    }
  }
  return null
}
