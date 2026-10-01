import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '../lib/cn'
import type { Tone } from '../lib/status'
import { Badge } from './Badge'
import { Avatar } from './Person'

const wells: Record<Tone, string> = {
  neutral: 'bg-surface-subtle text-ink-muted',
  brand: 'bg-primary-soft text-primary-soft-ink',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
}

export interface DecisionItemProps {
  title: string
  /** Kind of request: "Time off", "Open shift", "Swap". */
  kind: string
  kindTone?: Tone
  /** Person who asked (shows an avatar) … */
  person?: string
  /** … or an icon when there is no person. */
  icon?: LucideIcon
  iconTone?: Tone
  /** The facts and Shiftkiq's suggestion, in one or two sentences. */
  children: ReactNode
  /** Buttons: the suggested fix as primary, alternatives as secondary/ghost. */
  actions: ReactNode
  /** Mobile card layout with big, full-width buttons. */
  variant?: 'row' | 'card'
  meta?: string
  className?: string
}

/**
 * One thing the app couldn't decide alone. Always pair the problem with Shiftkiq's suggested fix
 * as the primary action ("Approve and give shift to Dev").
 */
export function DecisionItem({ title, kind, kindTone = 'info', person, icon: Icon, iconTone = 'neutral', children, actions, variant = 'row', meta, className }: DecisionItemProps) {
  if (variant === 'card') {
    return (
      <article className={cn('flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 shadow-sm', className)}>
        <div className="flex items-center gap-2">
          <Badge tone={kindTone}>{kind}</Badge>
          {meta && <span className="ml-auto text-caption font-normal text-ink-subtle">{meta}</span>}
        </div>
        <p className="m-0 text-[15px] font-semibold leading-[22px]">{title}</p>
        <p className="m-0 text-body text-ink-muted">{children}</p>
        <div className="mt-1 grid grid-cols-2 gap-2 [&>*]:h-11">{actions}</div>
      </article>
    )
  }
  return (
    <div className={cn('flex gap-4 p-5', className)}>
      {person ? (
        <Avatar name={person} size="lg" />
      ) : Icon ? (
        <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-lg', wells[iconTone])}>
          <Icon size={20} aria-hidden />
        </span>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{title}</span>
          <Badge tone={kindTone}>{kind}</Badge>
        </div>
        <p className="m-0 text-ink-muted">{children}</p>
        <div className="mt-2 flex flex-wrap gap-2">{actions}</div>
      </div>
    </div>
  )
}
