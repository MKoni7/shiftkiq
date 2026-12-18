import { formatHour } from '../lib/templates'

/** "3 – 8 PM" when both ends share AM/PM, else "8 PM – 12 AM". */
export function compactRange(start: number, end: number): string {
  const a = formatHour(start)
  const b = formatHour(end)
  const ap = (s: string) => s.slice(-2)
  return ap(a) === ap(b) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`
}
