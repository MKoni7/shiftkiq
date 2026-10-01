import type { ReactNode } from 'react'
import { cn } from '../lib/cn'

export interface ActivityItem {
  id: string
  /** "7:02 AM", "Tue 9:40 PM" */
  when: string
  text: ReactNode
}

/** "Handled for you": what Shiftkiq did on its own. Backed by auditApi.list(). */
export function ActivityFeed({ items, className }: { items: ActivityItem[]; className?: string }) {
  return (
    <ol className={cn('m-0 flex list-none flex-col p-0', className)}>
      {items.map((it, i) => (
        <li key={it.id} className={cn('flex gap-3 py-3', i < items.length - 1 && 'border-b border-border')}>
          <span className="w-16 shrink-0 text-caption font-normal leading-5 text-ink-subtle">{it.when}</span>
          <span className="text-body">{it.text}</span>
        </li>
      ))}
    </ol>
  )
}
