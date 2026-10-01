import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'

export interface EmptyStateProps {
  icon: LucideIcon
  title: string
  /** One sentence that removes fear of the action. */
  children?: ReactNode
  /** One primary button. */
  action?: ReactNode
  className?: string
}

/** What a screen shows when there's nothing yet. Never leave a blank table. */
export function EmptyState({ icon: Icon, title, children, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center gap-2 px-6 py-12 text-center', className)}>
      <div className="mb-2 grid h-12 w-12 place-items-center rounded-lg bg-surface-subtle text-ink-subtle">
        <Icon size={24} aria-hidden />
      </div>
      <p className="m-0 text-card-title">{title}</p>
      {children && <p className="m-0 mb-3 max-w-[340px] text-body text-ink-muted">{children}</p>}
      {action}
    </div>
  )
}
