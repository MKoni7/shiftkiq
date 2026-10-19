import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { AlertTriangle, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { cn } from '../lib/cn'
import { roleColor } from '../lib/format'
import { formatHour } from '../lib/templates'
import { Avatar } from './Person'

export type PersonShiftState = 'assigned' | 'callout' | 'cover' | 'proposed' | 'asked-off' | 'open'

/** One shift chip. `role` is that day's worker type (from the shift, not the person). Hours are decimal 0–24. */
export interface PersonShift {
  id?: string
  role: string
  roleColor?: string | null
  /** Shift template name ("Afternoon"). */
  template: string
  start: number
  end: number
  /** assigned (default) · callout (they called out) · cover (covering a call-out) · proposed (Shiftkiq suggests them) ·
   * asked-off (pending time-off request on this shift) · open (open-spots row only). */
  state?: PersonShiftState
}

export interface PersonDay {
  shifts: PersonShift[]
  /** Shown when there are no shifts: from availability, or approved time off. */
  status?: 'unavailable' | 'time-off'
}

export interface SchedulePerson {
  id?: string
  name: string
  /** Privilege level above Staff ("Supervisor", "Shift lead"); leave empty for Staff. */
  privilege?: string | null
  /** Section the row sits under; a divider ("SUPERVISOR · 1 person") shows where it changes. Leave out for no dividers. */
  group?: string | null
  /** Every role they're trained for. */
  roles: string[]
  /** max_hours_per_week */
  maxHours?: number | null
  /** Monday to Sunday. */
  days: PersonDay[]
}

export interface PersonScheduleDay {
  label: string
  date: number
  isToday?: boolean
  extra?: ReactNode
}

export interface PersonScheduleProps {
  days: PersonScheduleDay[]
  people: SchedulePerson[]
  /** Open spots per day, Monday to Sunday. */
  openSpots: PersonShift[][]
  /** Weekly hours budget for the footer ("of 300 h"). */
  budget?: number | null
  /** Weekly overtime line; within 2 h of it the hours turn amber. */
  overtimeAt?: number
  /** Open spots row expanded. Uncontrolled (open) when left out. */
  openExpanded?: boolean
  onOpenExpandedChange?: (open: boolean) => void
  onShiftClick?: (personIndex: number, dayIndex: number, shiftIndex: number) => void
  onOpenClick?: (dayIndex: number, shiftIndex: number) => void
  /** Click on a blank day: "Add shift for {name} on {day}". */
  onEmptyClick?: (personIndex: number, dayIndex: number) => void
  className?: string
}

const COUNTED: PersonShiftState[] = ['assigned', 'cover', 'asked-off']
const counts = (s: PersonShift) => COUNTED.includes(s.state ?? 'assigned')
const length = (s: PersonShift) => Math.max(0, s.end - s.start)
const fmtH = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "3 – 8 PM" when both ends share AM/PM, else "8 PM – 12 AM". */
export function compactRange(start: number, end: number): string {
  const a = formatHour(start)
  const b = formatHour(end)
  const ap = (s: string) => s.slice(-2)
  return ap(a) === ap(b) ? `${a.slice(0, -3)} – ${b}` : `${a} – ${b}`
}

const chipBox: Record<PersonShiftState, string> = {
  assigned: 'border-transparent bg-role-chip',
  cover: 'border-transparent bg-role-chip',
  'asked-off': 'border-transparent bg-role-chip',
  proposed: 'border-dashed border-primary bg-primary-soft',
  callout: 'border-danger-border bg-danger-soft',
  open: 'border-dashed border-warning bg-warning-soft',
}
const TAG: Partial<Record<PersonShiftState, [string, string]>> = {
  callout: ['Called out', 'text-danger'],
  cover: ['Covering', 'text-ink-muted'],
  proposed: ['Suggested', 'text-primary'],
  'asked-off': ['Asked off', 'text-info'],
  open: ['Open', 'text-warning'],
}
const SENTENCE: Record<PersonShiftState, string> = {
  assigned: '',
  callout: ' · called out',
  cover: ' · covering a call-out',
  proposed: ' · suggested by Shiftkiq, click to offer',
  'asked-off': ' · asked for this day off (pending)',
  open: ' · open, needs someone',
}

function ShiftChip({ shift, onClick }: { shift: PersonShift; onClick?: () => void }) {
  const st = shift.state ?? 'assigned'
  const range = compactRange(shift.start, shift.end)
  const tag = TAG[st]
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      title={`${shift.role} · ${shift.template} · ${range}${SENTENCE[st]}`}
      className={cn(
        'flex w-full min-w-0 flex-col overflow-hidden rounded-md border px-2 py-1.5 text-left',
        chipBox[st],
        onClick && 'hover:shadow-sm focus-visible:shadow-sm',
      )}
      style={{ ['--role' as string]: roleColor(shift.roleColor) } as CSSProperties}
    >
      <span className="flex min-w-0 items-center gap-[5px] text-[12px] font-semibold leading-4">
        <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: roleColor(shift.roleColor) }} />
        <span className={cn('truncate', st === 'callout' ? 'text-danger line-through' : 'text-ink')}>{shift.role}</span>
      </span>
      <span className="truncate text-[11.5px] leading-[15px] text-ink-muted">{shift.template}</span>
      <span className="truncate whitespace-nowrap text-[11.5px] leading-[15px] tabular text-ink-muted">{range}</span>
      {tag && <span className={cn('truncate text-[10px] font-semibold uppercase leading-[13px] tracking-[0.04em]', tag[1])}>{tag[0]}</span>}
    </Tag>
  )
}

function HoursCell({ hours, max, overtimeAt }: { hours: number; max?: number | null; overtimeAt: number }) {
  const over = hours > overtimeAt
  const near = !over && overtimeAt - hours <= 2
  const tone = over ? 'danger' : near ? 'warning' : null
  const pct = Math.min(1, max ? hours / max : 0)
  return (
    <div className="flex flex-col items-end gap-1">
      <span className="whitespace-nowrap text-body tabular">
        <b className={cn('font-semibold', tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-ink')}>{fmtH(hours)} h</b>
        {max ? <span className="text-small text-ink-subtle"> / {fmtH(max)}</span> : null}
      </span>
      <span aria-hidden className="h-1 w-16 overflow-hidden rounded-full bg-surface-subtle">
        <span className={cn('block h-full rounded-full', tone === 'danger' ? 'bg-danger' : tone === 'warning' ? 'bg-warning' : 'bg-primary')} style={{ width: `${pct * 100}%` }} />
      </span>
      {tone && (
        <span className={cn('whitespace-nowrap text-[11px] leading-[14px]', tone === 'danger' ? 'text-danger' : 'text-warning')}>
          {over ? `${fmtH(hours - overtimeAt)} h overtime` : `${fmtH(overtimeAt - hours)} h to overtime`}
        </span>
      )}
    </div>
  )
}

const cell = 'min-w-0 overflow-hidden border-l border-t border-border'

/**
 * The manager's week as one row per person (Schedule · By person): Mon–Sun across, each day's shifts as chips with that
 * day's worker type, template and hours; hours against their weekly max on the right; per-day totals at the bottom.
 * People are never grouped by role (one person can work different roles on different days). The header stays pinned
 * while the page scrolls; on narrow screens the table scrolls both ways inside one container.
 */
export function PersonSchedule({
  days, people, openSpots, budget, overtimeAt = 44, openExpanded, onOpenExpandedChange, onShiftClick, onOpenClick, onEmptyClick, className,
}: PersonScheduleProps) {
  const [ownOpen, setOwnOpen] = useState(true)
  const expanded = openExpanded ?? ownOpen
  const toggle = () => { setOwnOpen(!expanded); onOpenExpandedChange?.(!expanded) }

  const personHours = people.map((p) => p.days.reduce((n, d) => n + d.shifts.filter(counts).reduce((m, s) => m + length(s), 0), 0))
  const perDay = days.map((_, i) => {
    let ppl = 0
    let hrs = 0
    for (const p of people) {
      const on = p.days[i]?.shifts.filter(counts) ?? []
      if (on.length) ppl++
      hrs += on.reduce((m, s) => m + length(s), 0)
    }
    return { ppl, hrs }
  })
  const total = perDay.reduce((n, d) => n + d.hrs, 0)
  const openCount = openSpots.reduce((n, d) => n + d.length, 0)
  const openHours = openSpots.reduce((n, d) => n + d.reduce((m, s) => m + length(s), 0), 0)
  const openByDay = days.map((d, i) => [d.label, openSpots[i]?.length ?? 0] as const).filter(([, n]) => n > 0)

  return (
    <div className={cn('max-h-[calc(100dvh-7rem)] overflow-auto min-[1400px]:max-h-none min-[1400px]:overflow-x-clip min-[1400px]:overflow-y-visible', className)}>
      <div
        role="table"
        aria-label="Schedule by person"
        className="grid min-w-[1080px] overflow-clip rounded-lg border border-border bg-surface"
        style={{ gridTemplateColumns: '200px repeat(7, minmax(0, 1fr)) 100px' }}
      >
        {/* Header (pinned) */}
        <div role="row" className="contents">
          <div role="columnheader" className="sticky top-0 z-[3] flex items-end bg-surface px-3 py-2 text-caption text-ink-muted">Person</div>
          {days.map((d) => (
            <div
              key={`${d.label}${d.date}`}
              role="columnheader"
              className={cn('sticky top-0 z-[3] min-w-0 overflow-hidden border-l border-border px-2.5 py-2 text-caption', d.isToday ? 'bg-primary-soft text-primary-soft-ink' : 'bg-surface text-ink-muted')}
            >
              {d.label}{d.isToday && ' · today'}
              <b className={cn('block text-[16px] font-semibold leading-[22px] tabular', d.isToday ? 'text-primary-soft-ink' : 'text-ink')}>{d.date}</b>
              {d.extra}
            </div>
          ))}
          <div role="columnheader" className="sticky top-0 z-[3] flex flex-col items-end justify-end border-l border-border bg-surface px-3 py-2 text-caption text-ink-muted">
            This week<b className="text-[16px] font-semibold leading-[22px] text-ink">Hours</b>
          </div>
        </div>

        {/* Open spots bar: always visible, toggles the row of open chips */}
        {openCount > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={toggle}
            className="col-span-full flex min-w-0 items-center gap-2 border-t border-warning-border bg-warning-soft px-3 py-2 text-left text-small"
          >
            {expanded ? <ChevronDown size={16} aria-hidden className="shrink-0 text-ink-muted" /> : <ChevronRight size={16} aria-hidden className="shrink-0 text-ink-muted" />}
            <AlertTriangle size={16} aria-hidden className="shrink-0 text-warning" />
            <b className="shrink-0 font-semibold text-ink">Open spots · {openCount}</b>
            <span className="min-w-0 truncate text-caption text-ink-muted">
              {fmtH(openHours)} h unfilled{openByDay.map(([l, n]) => ` · ${l} ${n}`).join('')}
            </span>
            <span className="ml-auto shrink-0 text-caption font-medium text-ink-muted">{expanded ? 'Hide' : 'Show'}</span>
          </button>
        )}
        {openCount > 0 && expanded && (
          <div role="row" className="contents">
            <div role="rowheader" className="flex min-w-0 flex-col justify-center border-t border-border px-3 py-2">
              <span className="truncate font-semibold text-warning">Needs someone</span>
              <span className="truncate text-caption text-ink-subtle">Offer or post to the team</span>
            </div>
            {days.map((d, di) => (
              <div key={di} role="cell" className={cn(cell, 'flex flex-col justify-center gap-1 p-1.5', d.isToday && 'bg-today-col')}>
                {(openSpots[di] ?? []).map((s, si) => (
                  <ShiftChip key={s.id ?? si} shift={{ ...s, state: 'open' }} onClick={onOpenClick ? () => onOpenClick(di, si) : undefined} />
                ))}
              </div>
            ))}
            <div role="cell" className={cn(cell, 'flex flex-col items-end justify-center px-3 py-2')}>
              <b className="whitespace-nowrap font-semibold text-warning">{openCount} open</b>
              <span className="whitespace-nowrap text-caption text-ink-subtle">{fmtH(openHours)} h unfilled</span>
            </div>
          </div>
        )}

        {/* People */}
        {people.map((p, pi) => (
          <Fragment key={p.id ?? p.name}>
          {p.group && p.group !== people[pi - 1]?.group && (
            <div role="row" className="col-span-full flex min-w-0 items-baseline gap-2 border-t border-border bg-surface-subtle px-3 py-1.5 text-caption">
              <span className="font-semibold uppercase tracking-[0.04em] text-ink-muted">{p.group}</span>
              <span className="text-ink-subtle">{plural(people.filter((q) => q.group === p.group).length, 'person', 'people')}</span>
            </div>
          )}
          <div role="row" className="contents">
            <div role="rowheader" className="flex min-w-0 items-center gap-2.5 border-t border-border px-3 py-2">
              <Avatar name={p.name} />
              <span className="min-w-0">
                <span className="block truncate text-body font-medium text-ink">{p.name}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-caption font-normal text-ink-subtle">
                  {p.privilege && (
                    <span className="shrink-0 rounded-[4px] bg-primary-soft px-1.5 text-[10.5px] font-semibold leading-4 text-primary-soft-ink">{p.privilege}</span>
                  )}
                  <span className="truncate" title={p.roles.join(' · ')}>{p.roles.join(' · ')}</span>
                </span>
              </span>
            </div>
            {days.map((d, di) => {
              const day = p.days[di] ?? { shifts: [] }
              return (
                <div key={di} role="cell" className={cn(cell, 'flex min-h-[64px] flex-col justify-center gap-1 p-1.5', d.isToday && 'bg-today-col')}>
                  {day.shifts.map((s, si) => (
                    <ShiftChip key={s.id ?? si} shift={s} onClick={onShiftClick ? () => onShiftClick(pi, di, si) : undefined} />
                  ))}
                  {!day.shifts.length && day.status === 'unavailable' && (
                    <span className="truncate rounded-md border border-border bg-stripes px-2 py-1 text-[11.5px] leading-4 text-ink-subtle">Unavailable</span>
                  )}
                  {!day.shifts.length && day.status === 'time-off' && (
                    <span className="truncate rounded-md bg-info-soft px-2 py-1 text-[11.5px] font-medium leading-4 text-info">Time off</span>
                  )}
                  {!day.shifts.length && !day.status && onEmptyClick && (
                    <button
                      type="button"
                      aria-label={`Add shift for ${p.name} on ${d.label} ${d.date}`}
                      title={`Add shift for ${p.name} on ${d.label} ${d.date}`}
                      onClick={() => onEmptyClick(pi, di)}
                      className="grid h-full min-h-[48px] w-full place-items-center rounded-md text-ink-subtle opacity-0 transition-opacity hover:bg-surface-subtle hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Plus size={16} aria-hidden />
                    </button>
                  )}
                </div>
              )
            })}
            <div role="cell" className={cn(cell, 'flex items-center justify-end px-3 py-2')}>
              <HoursCell hours={personHours[pi] ?? 0} max={p.maxHours} overtimeAt={overtimeAt} />
            </div>
          </div>
          </Fragment>
        ))}

        {/* Per day */}
        <div role="row" className="contents">
          <div role="rowheader" className="flex items-center border-t border-border bg-surface-subtle px-3 py-2 text-small font-medium text-ink-muted">Per day</div>
          {perDay.map((d, i) => (
            <div key={i} role="cell" className={cn(cell, 'bg-surface-subtle px-2.5 py-2')}>
              <b className="block truncate text-small font-semibold text-ink">{plural(d.ppl, 'person', 'people')}</b>
              <span className="block truncate text-caption tabular text-ink-muted">{fmtH(d.hrs)} h</span>
            </div>
          ))}
          <div role="cell" className={cn(cell, 'flex flex-col items-end bg-surface-subtle px-3 py-2')}>
            <b className="whitespace-nowrap text-small font-semibold tabular text-ink">{fmtH(total)} h</b>
            {budget ? <span className="whitespace-nowrap text-caption text-ink-muted">of {fmtH(budget)} h</span> : null}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Key under the By person table. */
export function PersonScheduleLegend({ className }: { className?: string }) {
  const item = 'inline-flex items-center gap-1.5'
  const sw = 'inline-block h-2.5 w-3.5 rounded-[3px] border'
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-caption font-normal text-ink-subtle', className)}>
      <span className={item}><span aria-hidden className={cn(sw, 'border-transparent bg-role-chip')} style={{ ['--role' as string]: 'var(--role-amber)' } as CSSProperties} />Shift: worker type for that day, then the shift template and hours</span>
      <span className={item}><span aria-hidden className={cn(sw, 'border-dashed border-warning bg-warning-soft')} />Open, needs someone</span>
      <span className={item}><span aria-hidden className={cn(sw, 'border-dashed border-primary bg-primary-soft')} />Suggested by Shiftkiq</span>
      <span className={item}><span aria-hidden className={cn(sw, 'border-border bg-stripes')} />Unavailable</span>
    </div>
  )
}
