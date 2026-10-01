import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

const wells = {
  brand: 'bg-primary-soft text-primary-soft-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
}

export interface StatCardProps {
  label: string
  value: string | number
  /** One line that makes the number actionable: "44 filled · 5 open". */
  delta?: string
  icon: LucideIcon
  /** Tint the icon well only when the number itself is good news or a warning. */
  tone?: keyof typeof wells
  className?: string
}

/** KPI tile. Show 3–4 per row; each should link to where the user can act on it. */
export function StatCard({ label, value, delta, icon: Icon, tone = 'brand', className }: StatCardProps) {
  return (
    <div className={cn('flex items-center gap-4 rounded-lg border border-border bg-surface p-5 shadow-sm', className)}>
      <div className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-lg', wells[tone])}>
        <Icon size={22} aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="m-0 truncate text-small font-medium text-ink-muted">{label}</p>
        <p className="m-0 mt-0.5 text-stat tabular">{value}</p>
        {delta && <p className="m-0 mt-0.5 text-caption text-ink-subtle">{delta}</p>}
      </div>
    </div>
  )
}
