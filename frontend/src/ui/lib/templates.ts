/**
 * Shift templates split a day into back-to-back blocks set by the owner (Shift templates page).
 * Rule: templates on the same day NEVER overlap — each one starts at or after the previous one ends.
 * Hours are decimal 0–24 (24 = midnight at the end of the day, 13.5 = 1:30 PM).
 */
export interface ShiftTemplateRange {
  id?: string
  name: string
  start: number
  end: number
}

/** "6 AM", "2 PM", "12 AM"; long form "6:00 AM", "1:30 PM". */
export function formatHour(h: number, long = false): string {
  const x = ((h % 24) + 24) % 24
  const ap = x < 12 ? 'AM' : 'PM'
  const hh = Math.floor(x) % 12 === 0 ? 12 : Math.floor(x) % 12
  const mm = Math.round((x - Math.floor(x)) * 60)
  if (!long && mm === 0) return `${hh} ${ap}`
  return `${hh}:${String(mm).padStart(2, '0')} ${ap}`
}

export function formatRange(start: number, end: number, long = false): string {
  return `${formatHour(start, long)} – ${formatHour(end, long)}`
}

/** "HH:MM" or "HH:MM:SS" (API) → decimal hours. "00:00" as an end time means 24. */
export function parseTime(t: string, isEnd = false): number {
  const [h, m] = t.split(':').map(Number)
  const v = h + (m || 0) / 60
  return isEnd && v === 0 ? 24 : v
}

/**
 * Problems with a day's templates, as plain sentences for the Shift templates form.
 * Empty array = valid. Use the same check on the server before saving.
 */
export function validateDayTemplates(templates: ShiftTemplateRange[]): string[] {
  const errors: string[] = []
  const sorted = [...templates].sort((a, b) => a.start - b.start)
  for (const t of sorted) {
    if (t.end <= t.start) errors.push(`${t.name} must end after it starts.`)
  }
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]!
    const cur = sorted[i]!
    if (cur.start < prev.end) {
      errors.push(`${cur.name} starts at ${formatHour(cur.start)}, before ${prev.name} ends at ${formatHour(prev.end)}. Start it at ${formatHour(prev.end)} or later.`)
    }
  }
  return errors
}
