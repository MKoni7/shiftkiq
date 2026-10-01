import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { cn } from '../lib/cn'

export interface ComplianceBadgeProps {
  /** Hard rule violations (rulesApi.compliance → violations.length). Block Publish while > 0. */
  issues: number
  /** Warnings + overtime notes. */
  notes?: number
  onClick?: () => void
  className?: string
}

/** The week's labour-rules status. Lives in the TopBar of schedule screens; opens the full report. */
export function ComplianceBadge({ issues, notes = 0, onClick, className }: ComplianceBadgeProps) {
  const bad = issues > 0
  const Icon = bad ? ShieldAlert : ShieldCheck
  return (
    <button
      type="button"
      onClick={onClick}
      title="Ontario Employment Standards check"
      className={cn(
        'inline-flex h-control-sm items-center gap-1.5 rounded-md border px-3 text-small font-medium',
        bad ? 'border-danger-border bg-danger-soft text-danger' : 'border-success-border bg-success-soft text-success',
        className,
      )}
    >
      <Icon size={15} aria-hidden />
      {bad ? `${issues} rule issue${issues === 1 ? '' : 's'}` : 'Labour rules OK'}
      {!bad && notes > 0 && (
        <span className="text-warning">
          · {notes} note{notes === 1 ? '' : 's'}
        </span>
      )}
    </button>
  )
}
