import type { ReactNode } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X, type LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

type CalloutTone = 'info' | 'warning' | 'danger' | 'success'

const styles: Record<CalloutTone, { box: string; icon: string; Icon: LucideIcon }> = {
  info: { box: 'bg-info-soft border-info-border', icon: 'text-info', Icon: Info },
  warning: { box: 'bg-warning-soft border-warning-border', icon: 'text-warning', Icon: AlertTriangle },
  danger: { box: 'bg-danger-soft border-danger-border', icon: 'text-danger', Icon: AlertCircle },
  success: { box: 'bg-success-soft border-success-border', icon: 'text-success', Icon: CheckCircle2 },
}

export interface CalloutProps {
  tone?: CalloutTone
  /** States the outcome: "2 shifts left open". */
  title: ReactNode
  /** Explains why, in the engine's own words, and the next step. */
  children?: ReactNode
  icon?: LucideIcon
  /** Dismiss button. Never offer it for danger (critical) callouts. */
  onDismiss?: () => void
  className?: string
}

/** Inline message for announcements, unfilled-shift reasons and rule problems. */
export function Callout({ tone = 'info', title, children, icon, onDismiss, className }: CalloutProps) {
  const s = styles[tone]
  const Icon = icon ?? s.Icon
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-md border px-4 py-3', s.box, className)}>
      <Icon size={18} className={cn('mt-px shrink-0', s.icon)} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-body font-semibold text-ink">{title}</p>
        {children && <div className="mt-0.5 text-body text-ink-muted">{children}</div>}
      </div>
      {onDismiss && tone !== 'danger' && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="shrink-0 self-start text-ink-subtle hover:text-ink">
          <X size={16} aria-hidden />
        </button>
      )}
    </div>
  )
}
