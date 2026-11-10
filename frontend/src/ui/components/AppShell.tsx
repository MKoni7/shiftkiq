import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export interface AppShellProps {
  sidebar: ReactNode
  topbar: ReactNode
  children: ReactNode
  /** Sticky bar at the bottom of the main column (e.g. Publish actions). */
  footer?: ReactNode
  /** Extra classes for the footer bar, e.g. `bottom-16 lg:bottom-0` to sit above a phone TabBar. */
  footerClassName?: string
  className?: string
}

/** Desktop layout: 248px sidebar (hidden under 1024px), 56px top bar, content on canvas. */
export function AppShell({ sidebar, topbar, children, footer, footerClassName, className }: AppShellProps) {
  return (
    <div className={cn('flex min-h-screen bg-canvas text-ink', className)}>
      <div className="hidden lg:flex">{sidebar}</div>
      <div className="flex min-w-0 flex-1 flex-col">
        {topbar}
        <main className="flex flex-1 flex-col gap-6 px-4 py-6 md:px-8">{children}</main>
        {footer && <div className={cn('sticky bottom-0 z-20 border-t border-border bg-surface px-4 py-3.5 md:px-8', footerClassName)}>{footer}</div>}
      </div>
    </div>
  )
}
