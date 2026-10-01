import type { CSSProperties, HTMLAttributes } from 'react'
import { cn } from '../lib/cn'
import { roleColor } from '../lib/format'

export type ShiftState = 'assigned' | 'open' | 'proposed' | 'callout'

export interface ShiftBlockProps extends HTMLAttributes<HTMLElement> {
  /** "9–5" in the grid, "9:00 AM – 5:00 PM" elsewhere. */
  time: string
  /** Short name ("Sarah L."), or omit for an open shift. */
  who?: string
  /** worker_type_color or a role token name. Used for the tint of assigned shifts. */
  roleColor?: string | null
  state?: ShiftState
  /** Small uppercase tag in the corner: "New", "Open". */
  tag?: string
  /** Renders a <button> so the block can open the shift detail. */
  onClick?: () => void
}

const stateClasses: Record<ShiftState, string> = {
  assigned: 'bg-role-tint border-transparent',
  open: 'bg-warning-soft border-dashed border-warning',
  proposed: 'bg-primary-soft border-dashed border-primary',
  callout: 'bg-danger-soft border-danger-border',
}
const whoClasses: Record<ShiftState, string> = {
  assigned: 'text-ink',
  open: 'text-warning',
  proposed: 'text-primary-soft-ink',
  callout: 'text-danger',
}
const tagClasses: Record<ShiftState, string> = {
  assigned: 'text-ink-subtle',
  open: 'text-warning',
  proposed: 'text-primary',
  callout: 'text-danger',
}

/**
 * One shift in the week grid. Text is always ink (never the role colour), so any colour a
 * manager picks for a role stays readable.
 */
export function ShiftBlock({ time, who, roleColor: rc, state = 'assigned', tag, onClick, className, style, ...rest }: ShiftBlockProps) {
  const label = who ?? (state === 'open' ? 'Open' : '')
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'relative flex min-w-0 flex-col gap-0.5 rounded-sm border px-2 py-1.5 text-left text-caption',
        stateClasses[state],
        onClick && 'cursor-pointer hover:shadow-md',
        className,
      )}
      style={{ ['--role' as string]: roleColor(rc), ...style } as CSSProperties}
      {...rest}
    >
      {tag && <span className={cn('absolute right-1.5 top-1 text-[10px] font-semibold uppercase leading-3 tracking-wide', tagClasses[state])}>{tag}</span>}
      <span className="text-caption font-medium tabular text-ink-muted">{time}</span>
      <span className={cn('truncate font-medium', whoClasses[state])}>{label}</span>
    </Tag>
  )
}
