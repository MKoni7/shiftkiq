import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

export interface SegmentedControlProps<T extends string> {
  options: Array<{ value: T; label: string; icon?: LucideIcon }>
  value: T
  onChange: (value: T) => void
  /** Accessible name for the group. */
  label: string
  size?: 'sm' | 'md'
  /** Stretch segments to fill the width (mobile). */
  block?: boolean
  className?: string
}

/** Pick one of a few modes: build strategy, Swap / Give away / Call out, By hour / By person. */
export function SegmentedControl<T extends string>({ options, value, onChange, label, size = 'sm', block, className }: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn('inline-flex flex-wrap gap-0.5 rounded-md bg-surface-subtle p-[3px]', block && 'flex w-full', className)}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex items-center justify-center gap-1.5 rounded-[6px] px-3 font-medium transition-colors',
              size === 'sm' ? 'h-[30px] text-small' : 'h-[38px] text-body',
              block && 'flex-1',
              on ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
            )}
          >
            {o.icon && <o.icon size={16} aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
