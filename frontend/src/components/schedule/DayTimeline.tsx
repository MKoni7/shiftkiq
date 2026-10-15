import type { StoreDayHours } from '../../api/schedule'
import type { ShiftTemplate } from '../../types'
import { cn, formatHour, formatRange, parseTime } from '../../ui'

/**
 * One day's shift templates as a strip from 6 AM to midnight, so order and gaps are obvious.
 * Store hours (if set) are shaded behind; overlapping templates are drawn in the warning colour.
 */
export default function DayTimeline({
  templates, hours, overlapping, startHour = 6, endHour = 24,
}: {
  templates: ShiftTemplate[]
  hours?: StoreDayHours | null
  overlapping?: Set<string>
  startHour?: number
  endHour?: number
}) {
  const span = endHour - startHour
  const pct = (h: number) => `${((Math.min(Math.max(h, startHour), endHour) - startHour) / span) * 100}%`
  const width = (s: number, e: number) => `${((Math.min(e, endHour) - Math.max(s, startHour)) / span) * 100}%`
  const open = hours && !hours.closed && hours.open && hours.close
    ? { s: parseTime(hours.open), e: parseTime(hours.close, true) }
    : null
  const ticks = [6, 9, 12, 15, 18, 21, 24].filter((h) => h >= startHour && h <= endHour)

  return (
    <div className="mt-2" aria-hidden>
      <div className="relative h-5 overflow-hidden rounded-sm bg-surface-subtle">
        {open && open.e > open.s && (
          <div className="absolute inset-y-0 bg-success-soft" style={{ left: pct(open.s), width: width(open.s, open.e) }} />
        )}
        {templates.map((t) => {
          const s = parseTime(t.start_time)
          const e = parseTime(t.end_time, true)
          if (e <= s) return null
          const clash = overlapping?.has(t.id)
          return (
            <div
              key={t.id}
              title={`${t.name}, ${formatRange(s, e, true)}`}
              className={cn(
                'absolute inset-y-0.5 truncate rounded-[3px] border px-1 text-[10px] font-semibold leading-[14px]',
                clash ? 'border-warning bg-warning-soft text-warning' : 'border-primary bg-primary-soft text-primary-soft-ink',
              )}
              style={{ left: pct(s), width: width(s, e) }}
            >
              {t.name}
            </div>
          )
        })}
      </div>
      <div className="relative mt-0.5 h-3">
        {ticks.map((h) => (
          <span key={h} className="absolute -translate-x-1/2 whitespace-nowrap text-[10px] leading-3 text-ink-subtle first:translate-x-0 last:-translate-x-full" style={{ left: pct(h) }}>
            {formatHour(h)}
          </span>
        ))}
      </div>
    </div>
  )
}
