import type { Shift, TimeClockEntry } from '../types'

/** Show the clock this long before a shift starts (IMPLEMENTATION.md 3d). */
export const CLOCK_LEAD_MINUTES = 30

/** A shift's start and end as Dates; an end at or before the start runs past midnight. */
export function shiftBounds(s: Pick<Shift, 'date' | 'start_time' | 'end_time'>): { start: Date; end: Date } {
  const start = new Date(`${s.date}T${s.start_time.slice(0, 5)}:00`)
  const end = new Date(`${s.date}T${s.end_time.slice(0, 5)}:00`)
  if (end <= start) end.setDate(end.getDate() + 1)
  return { start, end }
}

/** "2:00 PM", "12:00 AM" */
export function clockTime(d: Date): string {
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

/** "2:00 – 8:00 PM" style range for a shift. */
export function shiftRange(s: Pick<Shift, 'date' | 'start_time' | 'end_time'>): string {
  const { start, end } = shiftBounds(s)
  return `${clockTime(start)} – ${clockTime(end)}`
}

/** "Grill · Mid" (role, then the shift's name when it isn't just the role). */
export function shiftLabel(s: Pick<Shift, 'worker_type_name' | 'title'>): string {
  const role = s.worker_type_name ?? s.title
  return s.title && s.title !== role ? `${role} · ${s.title}` : role
}

/** "6 min", "1 h 5 m", "2 h" */
export function duration(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000))
  if (mins < 60) return `${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `${h} h ${m} m` : `${h} h`
}

export interface HomeClock {
  state: 'before' | 'clocked_in' | 'flagged'
  stateLabel: string
  /** The shift the clock is about (may be undefined when clocked in without one). */
  shift?: Shift
}

/**
 * What the top of the worker's home shows: the clock while clocked in, or from 30 minutes before a shift starts
 * until it ends; otherwise null (show the next shift instead).
 */
export function homeClock(now: Date, myShifts: Shift[], active: TimeClockEntry | null | undefined): HomeClock | null {
  if (active && !active.clock_out) {
    const shift = myShifts.find((s) => s.id === active.shift_id)
    const since = duration(now.getTime() - new Date(active.clock_in).getTime())
    return { state: active.status === 'flagged' ? 'flagged' : 'clocked_in', stateLabel: `Clocked in · ${since}`, shift }
  }
  for (const s of myShifts) {
    const { start, end } = shiftBounds(s)
    if (now >= end) continue
    const lead = start.getTime() - now.getTime()
    if (lead > CLOCK_LEAD_MINUTES * 60000) return null
    return { state: 'before', stateLabel: lead > 0 ? `Starts in ${duration(lead)}` : `Started ${duration(-lead)} ago`, shift: s }
  }
  return null
}

/** The worker's own upcoming shifts (not finished yet), soonest first. */
export function upcomingShifts(now: Date, shifts: Shift[], userId: string | undefined): Shift[] {
  return shifts
    .filter((s) => s.assigned_to === userId && s.status === 'assigned' && shiftBounds(s).end > now)
    .sort((a, b) => shiftBounds(a).start.getTime() - shiftBounds(b).start.getTime())
}
