import { LogIn, LogOut } from 'lucide-react'
import { cn } from '../lib/cn'
import { Badge } from './Badge'
import { Button } from './Button'
import { RoleDot } from './Person'

export type ClockState = 'before' | 'clocked_in' | 'flagged'

export interface ClockCardProps {
  state: ClockState
  /** Live time: "8:54 AM" */
  now: string
  /** "Starts in 6 min", "Clocked in · 2 h 14 m" */
  stateLabel: string
  /** "Grill · 9:00 AM – 5:00 PM" */
  shift: string
  roleColor?: string | null
  location?: string
  onClock: () => void
  busy?: boolean
  className?: string
}

/** The worker's clock: state, live time, current/next shift and one big action. */
export function ClockCard({ state, now, stateLabel, shift, roleColor, location, onClock, busy, className }: ClockCardProps) {
  const inShift = state === 'clocked_in'
  return (
    <section className={cn('flex flex-col gap-3.5 rounded-xl border border-border bg-surface p-5 shadow-sm', className)}>
      <div className="flex items-center gap-2">
        <Badge tone={state === 'flagged' ? 'warning' : inShift ? 'success' : 'brand'}>{stateLabel}</Badge>
        {location && <span className="ml-auto text-small text-ink-subtle">{location}</span>}
      </div>
      <div>
        <p className="m-0 text-[40px] font-650 leading-[44px] tracking-[-0.03em] tabular">{now}</p>
        <p className="m-0 flex items-center gap-1.5 text-body text-ink-muted">
          <RoleDot color={roleColor} /> {shift}
        </p>
      </div>
      <Button size="lg" block variant={inShift ? 'secondary' : 'primary'} icon={inShift ? LogOut : LogIn} loading={busy} onClick={onClock}>
        {inShift ? 'Clock out' : 'Clock in'}
      </Button>
    </section>
  )
}
