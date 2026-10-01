import type { HTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { statusLabel, toneForStatus, type Tone } from '../lib/status'

const tones: Record<Tone, string> = {
  neutral: 'bg-surface-subtle text-ink-muted',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  brand: 'bg-primary-soft text-primary-soft-ink',
}

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone
  /** Leading dot (default on). Turn off for counts like "2 open". */
  dot?: boolean
}

/** A dot plus a word — status never relies on colour alone. */
export function Badge({ tone = 'neutral', dot = true, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn('inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-sm px-2 text-caption', tones[tone], className)}
      {...rest}
    >
      {dot && <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export interface StatusBadgeProps extends Omit<BadgeProps, 'tone' | 'children'> {
  /** Raw API status: open, assigned, pending_approval, cancelled, draft, published… */
  status: string
}

/** Badge for an API status value. Replaces frontend/src/components/common/Badge.tsx. */
export function StatusBadge({ status, ...rest }: StatusBadgeProps) {
  return (
    <Badge tone={toneForStatus(status)} {...rest}>
      {statusLabel(status)}
    </Badge>
  )
}
