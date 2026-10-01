import type { ReactNode } from 'react'
import { cn } from '../lib/cn'
import { RoleDot } from './Person'
import { ShiftBlock, type ShiftBlockProps } from './ShiftBlock'

export interface WeekDay {
  /** "Mon" */
  label: string
  /** Day of month: 5 */
  date: number
  isToday?: boolean
  /** e.g. a holiday badge under the date */
  extra?: ReactNode
}

export interface WeekRole {
  id: string
  name: string
  /** worker_type_color or role token */
  color?: string | null
  /** "2 per day" */
  subtitle?: string
  /** 7 entries, Monday first; each is the list of shifts that day. */
  days: Array<Array<Omit<ShiftBlockProps, 'roleColor'> & { id?: string }>>
}

export interface WeekGridProps {
  days: WeekDay[]
  roles: WeekRole[]
  onShiftClick?: (roleId: string, dayIndex: number, shiftIndex: number) => void
  className?: string
}

/**
 * Roles down the side, Monday–Sunday across. Open slots are explicit open blocks so gaps are never
 * ambiguous. Below 768px, replace with a single-day list rather than shrinking this.
 */
export function WeekGrid({ days, roles, onShiftClick, className }: WeekGridProps) {
  return (
    <div className={cn('overflow-x-auto', className)}>
      <div
        role="table"
        aria-label="Week schedule"
        className="grid min-w-[720px] overflow-hidden rounded-lg border border-border bg-surface"
        style={{ gridTemplateColumns: '112px repeat(7, minmax(0, 1fr))' }}
      >
        <div role="row" className="contents">
          <div role="columnheader" className="border-b border-border" />
          {days.map((d) => (
            <div
              role="columnheader"
              key={d.label}
              className={cn(
                'border-b border-l border-border p-2 text-caption text-ink-muted',
                d.isToday && 'bg-primary-soft text-primary-soft-ink',
              )}
            >
              {d.label}
              {d.isToday && ' · today'}
              <b className={cn('block text-[15px] font-semibold leading-5 tabular', d.isToday ? 'text-primary-soft-ink' : 'text-ink')}>{d.date}</b>
              {d.extra}
            </div>
          ))}
        </div>
        {roles.map((role, ri) => {
          const last = ri === roles.length - 1
          return (
            <div role="row" className="contents" key={role.id}>
              <div role="rowheader" className={cn('flex items-start gap-2 p-2.5 text-small font-medium', !last && 'border-b border-border')}>
                <RoleDot color={role.color} className="mt-[5px]" />
                <span>
                  {role.name}
                  {role.subtitle && <small className="block text-caption font-normal text-ink-subtle">{role.subtitle}</small>}
                </span>
              </div>
              {role.days.map((shifts, di) => (
                <div role="cell" key={di} className={cn('flex min-h-[44px] flex-col gap-1 border-l border-border p-1', !last && 'border-b')}>
                  {shifts.map((s, si) => (
                    <ShiftBlock
                      key={s.id ?? si}
                      {...s}
                      roleColor={role.color}
                      onClick={onShiftClick ? () => onShiftClick(role.id, di, si) : undefined}
                    />
                  ))}
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Legend for the grid's shift states. */
export function WeekGridLegend({ className }: { className?: string }) {
  const item = (box: string, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cn('h-2.5 w-3.5 rounded-[3px] border', box)} />
      {label}
    </span>
  )
  return (
    <div className={cn('flex flex-wrap gap-4 text-caption font-normal text-ink-subtle', className)}>
      {item('border-dashed border-warning bg-warning-soft', 'Open, needs someone')}
      {item('border-danger-border bg-danger-soft', 'Called out')}
      {item('border-dashed border-primary bg-primary-soft', 'Proposed, not applied yet')}
    </div>
  )
}
