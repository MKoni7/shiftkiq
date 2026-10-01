import { cn } from '../lib/cn'

export interface HoursRow {
  name: string
  scheduled: number
  target: number
}

/** Scheduled vs target hours per person — shows how fair a built week is. */
export function HoursList({ rows, className }: { rows: HoursRow[]; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2.5', className)}>
      {rows.map((r) => {
        const pct = Math.min(100, Math.round((r.scheduled / Math.max(r.target, 1)) * 100))
        const over = r.scheduled > r.target
        return (
          <div key={r.name} className="grid grid-cols-[76px_minmax(0,1fr)_56px] items-center gap-2.5 text-small">
            <span className="truncate">{r.name}</span>
            <span className="block h-1.5 rounded-full bg-surface-subtle" role="meter" aria-valuemin={0} aria-valuemax={r.target} aria-valuenow={r.scheduled} aria-label={`${r.name} hours`}>
              <span className={cn('block h-1.5 rounded-full', over ? 'bg-warning' : 'bg-primary')} style={{ width: `${pct}%` }} />
            </span>
            <span className="text-right tabular text-ink-muted">{r.scheduled} / {r.target}</span>
          </div>
        )
      })}
    </div>
  )
}
