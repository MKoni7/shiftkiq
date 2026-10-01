import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../lib/cn'
import { initials, roleColor } from '../lib/format'

export interface AvatarProps {
  name: string
  size?: 'md' | 'lg'
  className?: string
}

/** Initials in a circle. 28px (md) in lists, 40px (lg) in headers and decision rows. */
export function Avatar({ name, size = 'md', className }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-surface-subtle font-semibold text-ink-muted',
        size === 'lg' ? 'h-10 w-10 text-[14px]' : 'h-7 w-7 text-[11px]',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

export interface RoleDotProps {
  /** Role token ("amber") or worker_type_color hex. */
  color?: string | null
  className?: string
}

/** 8px job-role dot. Always next to the role name — colour never carries meaning alone. */
export function RoleDot({ color, className }: RoleDotProps) {
  return <span aria-hidden className={cn('inline-block h-2 w-2 shrink-0 rounded-full', className)} style={{ background: roleColor(color) }} />
}

export interface PersonChipProps {
  name: string
  /** Second line: "Cashier · 32 h this week". */
  meta?: ReactNode
  /** Role colour for a dot before the meta line. */
  roleColor?: string | null
  size?: 'md' | 'lg'
  className?: string
  style?: CSSProperties
}

/** Avatar + name (+ optional meta). Use wherever a person appears. */
export function PersonChip({ name, meta, roleColor: rc, size = 'md', className, style }: PersonChipProps) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2.5', className)} style={style}>
      <Avatar name={name} size={size} />
      <span className="min-w-0">
        <span className="block truncate text-body font-medium text-ink">{name}</span>
        {meta && (
          <span className="flex items-center gap-1.5 text-caption font-normal text-ink-subtle">
            {rc !== undefined && <RoleDot color={rc} />}
            <span className="truncate">{meta}</span>
          </span>
        )}
      </span>
    </span>
  )
}
