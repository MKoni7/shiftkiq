import type { HTMLAttributes, ReactNode } from 'react'
import { cn } from '../lib/cn'

/** White (dark: slate-900) surface with a hairline and shadow-sm. Don't nest cards. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('rounded-lg border border-border bg-surface shadow-sm', className)} {...rest} />
}

export interface CardHeaderProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title: ReactNode
  /** Right-aligned badge, link or button. */
  actions?: ReactNode
  /** Heading level for the title (default h2). */
  as?: 'h2' | 'h3'
}

export function CardHeader({ title, actions, as: H = 'h2', className, ...rest }: CardHeaderProps) {
  return (
    <header className={cn('flex items-center gap-3 border-b border-border px-5 py-4', className)} {...rest}>
      <H className="m-0 text-card-title">{title}</H>
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </header>
  )
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...rest} />
}
