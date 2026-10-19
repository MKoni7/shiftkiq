import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent, type ReactNode } from 'react'
import { cn } from '../lib/cn'
import { roleColor } from '../lib/format'
import { formatHour, formatRange, validateDayTemplates, type ShiftTemplateRange } from '../lib/templates'

export type CalendarWorkerState = 'assigned' | 'open' | 'proposed' | 'callout' | 'cover'

export interface CalendarWorker {
  id?: string
  /** Worker type (job role) name: "Grill". */
  role: string
  /** worker_type_color or a role token name ("amber"). */
  roleColor?: string | null
  /** Short name "Sarah L."; omit for an open spot. */
  name?: string
  state?: CalendarWorkerState
}

export interface CalendarBlock {
  template: ShiftTemplateRange
  workers: CalendarWorker[]
}

export interface CalendarDay {
  /** "Mon" */
  label: string
  /** Day of month */
  date: number
  isToday?: boolean
  /** Under the date, e.g. a holiday badge. */
  extra?: ReactNode
  /** This day's templates, back to back, each with its people. */
  blocks: CalendarBlock[]
}

export interface ScheduleCalendarProps {
  days: CalendarDay[]
  /** First hour on the axis (default 6 = 6 AM). */
  startHour?: number
  /** Last hour on the axis (default 24 = midnight). */
  endHour?: number
  /** Pixel height of one hour (default 40). */
  hourHeight?: number
  /** Show each template's name in its outline (for touch screens, where hover doesn't exist). */
  showNames?: boolean
  /** Current time in decimal hours; draws the red "now" line on the isToday column. */
  now?: number
  onBlockClick?: (dayIndex: number, blockIndex: number) => void
  onWorkerClick?: (dayIndex: number, blockIndex: number, workerIndex: number) => void
  /**
   * Drag-to-assign: people (assigned, covering or proposed) can be dragged onto an open spot.
   * Called on drop; check the rules there and say why if it can't happen.
   */
  onWorkerDrop?: (from: WorkerRef, to: WorkerRef) => void
  className?: string
}

/** Where a person sits in `days`: day, block (template) and worker index. */
export interface WorkerRef {
  day: number
  block: number
  worker: number
}

const DRAG_TYPE = 'application/x-shiftkiq-worker'

const TAG: Partial<Record<CalendarWorkerState, string>> = { callout: 'Called out', cover: 'Covering', proposed: 'New' }

const workerBox: Record<CalendarWorkerState, string> = {
  assigned: 'border-transparent bg-role-tint',
  cover: 'border-transparent bg-role-tint',
  open: 'border-dashed border-warning bg-warning-soft',
  proposed: 'border-dashed border-primary bg-primary-soft',
  callout: 'border-danger-border bg-danger-soft',
}
const workerName: Record<CalendarWorkerState, string> = {
  assigned: 'text-ink',
  cover: 'text-ink',
  open: 'text-warning',
  proposed: 'text-ink',
  callout: 'text-danger line-through',
}
const tagColor: Record<CalendarWorkerState, string> = {
  assigned: 'text-ink-muted',
  cover: 'text-ink-muted',
  open: 'text-warning',
  proposed: 'text-primary',
  callout: 'text-danger',
}

/**
 * The manager's week: hours of the day down the side, Monday–Sunday across. Each shift template
 * the owner set up is an outline spanning its hours; inside are the people (with worker type).
 * Hover or focus an outline to see the template's name. Templates never overlap, so each outline
 * uses the full width of its day.
 */
export function ScheduleCalendar({
  days, startHour = 6, endHour = 24, hourHeight = 40, showNames = false, now, onBlockClick, onWorkerClick, onWorkerDrop, className,
}: ScheduleCalendarProps) {
  const hours = useMemo(() => Array.from({ length: endHour - startHour }, (_, i) => startHour + i), [startHour, endHour])
  const bodyHeight = (endHour - startHour) * hourHeight

  // Open on the week's earliest shift instead of the top of the axis; earlier hours stay a scroll away.
  const weekKey = days.map((d) => `${d.label}${d.date}`).join()
  const earliest = useMemo(() => {
    let min: number | undefined
    days.forEach((d) => d.blocks.forEach((b) => { if (min === undefined || b.template.start < min) min = b.template.start }))
    return min
  }, [days])
  const scroller = useRef<HTMLDivElement>(null)
  const applied = useRef<{ week: string; hadShifts: boolean; top: number; moved: boolean } | null>(null)
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el) return
    const prev = applied.current
    const newWeek = !prev || prev.week !== weekKey
    // Same week: only catch up once if its shifts arrived after the first render, and never over the user's own scrolling.
    if (!newWeek && (prev.hadShifts || earliest === undefined || prev.moved)) return
    const top = earliest === undefined ? 0 : Math.max(0, (earliest - startHour) * hourHeight)
    el.scrollTop = top
    applied.current = { week: weekKey, hadShifts: earliest !== undefined, top: el.scrollTop, moved: false }
  }, [weekKey, earliest, startHour, hourHeight])

  if (import.meta.env?.DEV) {
    days.forEach((d) => {
      const errs = validateDayTemplates(d.blocks.map((b) => b.template))
      if (errs.length) console.warn(`[ScheduleCalendar] ${d.label}: ${errs.join(' ')}`)
    })
  }

  return (
    <div
      ref={scroller}
      onScroll={(e) => { const a = applied.current; if (a && Math.abs(e.currentTarget.scrollTop - a.top) > 1) a.moved = true }}
      className={cn('max-h-[70vh] overflow-auto', className)}
    >
      <div
        className="mt-1 grid min-w-[1000px] rounded-lg border border-border bg-surface"
        style={{ gridTemplateColumns: '56px repeat(7, minmax(0, 1fr))' }}
      >
        <div className="sticky top-0 z-[6] border-b border-border bg-surface" />
        {days.map((d) => (
          <div
            key={`${d.label}${d.date}`}
            className={cn('sticky top-0 z-[6] border-b border-l border-border px-2.5 py-2 text-caption text-ink-muted', d.isToday ? 'bg-primary-soft text-primary-soft-ink' : 'bg-surface')}
          >
            {d.label}
            {d.isToday && ' · today'}
            <b className={cn('block text-[16px] font-semibold leading-[22px] tabular', d.isToday ? 'text-primary-soft-ink' : 'text-ink')}>{d.date}</b>
            {d.extra}
          </div>
        ))}

        <div className="relative" style={{ height: bodyHeight }} aria-hidden>
          {hours.map((h, i) => (
            <span
              key={h}
              className="absolute right-2 whitespace-nowrap text-[11px] font-medium leading-[14px] tabular text-ink-subtle"
              style={{ top: i === 0 ? 3 : i * hourHeight - 7 }}
            >
              {formatHour(h)}
            </span>
          ))}
        </div>

        {days.map((d, di) => (
          <div
            key={`col${d.label}${d.date}`}
            className="relative border-l border-border"
            style={{
              height: bodyHeight,
              backgroundColor: d.isToday ? 'color-mix(in srgb, var(--primary-soft) 55%, var(--surface))' : undefined,
              backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0, var(--border) 1px, transparent 1px, transparent ${hourHeight}px)`,
            }}
          >
            {d.isToday && now !== undefined && now >= startHour && now <= endHour && (
              <div
                className="pointer-events-none absolute inset-x-0 z-[4] h-0.5 bg-danger-solid before:absolute before:-left-[5px] before:-top-1 before:h-2.5 before:w-2.5 before:rounded-full before:bg-danger-solid"
                style={{ top: Math.round((now - startHour) * hourHeight) }}
                aria-label={`Now, ${formatHour(now, true)}`}
              />
            )}
            {d.blocks.map((b, bi) => (
              <TemplateBlock
                key={b.template.id ?? `${b.template.name}${bi}`}
                block={b}
                top={(Math.max(b.template.start, startHour) - startHour) * hourHeight + 2}
                height={(Math.min(b.template.end, endHour) - Math.max(b.template.start, startHour)) * hourHeight - 4}
                showName={showNames}
                onClick={onBlockClick ? () => onBlockClick(di, bi) : undefined}
                onWorkerClick={onWorkerClick ? (wi) => onWorkerClick(di, bi, wi) : undefined}
                onWorkerDrop={onWorkerDrop ? (from, wi) => onWorkerDrop(from, { day: di, block: bi, worker: wi }) : undefined}
                at={{ day: di, block: bi }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

interface TemplateBlockProps {
  block: CalendarBlock
  /** Pixel position on the hour axis; omit both for the stacked (phone) layout. */
  top?: number
  height?: number
  showName: boolean
  onClick?: () => void
  onWorkerClick?: (workerIndex: number) => void
  /** Drag-to-assign: a person from `from` was dropped on this block's open spot `workerIndex`. */
  onWorkerDrop?: (from: WorkerRef, workerIndex: number) => void
  /** This block's day/block index, so a dragged person knows where it came from. */
  at?: { day: number; block: number }
}

/** One shift template's outline for one day. */
export function TemplateBlock({ block, top, height, showName, onClick, onWorkerClick, onWorkerDrop, at }: TemplateBlockProps) {
  const [dropTarget, setDropTarget] = useState<number | null>(null)
  const stacked = top === undefined
  const { template: t, workers } = block
  const open = workers.filter((w) => w.state === 'open').length
  const total = workers.filter((w) => w.state !== 'callout').length
  const range = formatRange(t.start, t.end)
  const status = open ? `${open} open` : `${total} of ${total} filled`
  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`${t.name}, ${range}, ${total - open} of ${total} filled`}
      onClick={onClick}
      className={cn(
        'group flex flex-col gap-[5px] rounded-md border-[1.5px] bg-surface p-1.5 outline-none',
        stacked ? 'relative' : 'absolute inset-x-1 z-[1]',
        'hover:z-10 hover:border-primary hover:shadow-md focus-visible:z-10 focus-visible:border-primary focus-visible:shadow-md',
        open ? 'border-warning' : 'border-border-strong',
        onClick && 'cursor-pointer',
      )}
      style={stacked ? undefined : { top, height }}
    >
      <div className="flex flex-col gap-px border-b border-border px-0.5 pb-[5px]">
        {showName && <span className="truncate text-[12px] font-semibold leading-[15px] text-ink">{t.name}</span>}
        <span className="whitespace-nowrap text-[11px] font-semibold leading-[14px] tabular text-ink-muted">{range}</span>
        <span className={cn('whitespace-nowrap text-[11px] leading-[14px]', open ? 'font-semibold text-warning' : 'font-medium text-ink-subtle')}>{status}</span>
      </div>
      {workers.map((w, wi) => {
        const st = w.state ?? 'assigned'
        const Tag = onWorkerClick ? 'button' : 'div'
        const canDrag = !!onWorkerDrop && !!at && (st === 'assigned' || st === 'cover' || st === 'proposed')
        const canDrop = !!onWorkerDrop && st === 'open'
        return (
          <Tag
            key={w.id ?? wi}
            type={onWorkerClick ? 'button' : undefined}
            onClick={onWorkerClick ? (e: MouseEvent) => { e.stopPropagation(); onWorkerClick(wi) } : undefined}
            draggable={canDrag || undefined}
            onDragStart={canDrag ? (e: DragEvent) => {
              e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ day: at!.day, block: at!.block, worker: wi }))
              e.dataTransfer.effectAllowed = 'copy'
            } : undefined}
            onDragOver={canDrop ? (e: DragEvent) => {
              if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
              e.preventDefault()
              setDropTarget(wi)
            } : undefined}
            onDragLeave={canDrop ? () => setDropTarget(null) : undefined}
            onDrop={canDrop ? (e: DragEvent) => {
              e.preventDefault()
              setDropTarget(null)
              const raw = e.dataTransfer.getData(DRAG_TYPE)
              if (raw) onWorkerDrop!(JSON.parse(raw) as WorkerRef, wi)
            } : undefined}
            className={cn(
              'flex min-w-0 flex-col gap-px rounded-[5px] border px-1.5 py-1 text-left',
              workerBox[st],
              canDrag && 'cursor-grab active:cursor-grabbing',
              dropTarget === wi && 'ring-2 ring-primary',
            )}
            style={{ ['--role' as string]: roleColor(w.roleColor) } as CSSProperties}
          >
            <span className="flex items-center gap-[5px] truncate text-[11px] font-semibold leading-[14px] text-ink-muted">
              <span aria-hidden className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: roleColor(w.roleColor) }} />
              {w.role}
            </span>
            <span className={cn('truncate text-[12.5px] font-medium leading-4', workerName[st])}>{st === 'open' ? 'Needs someone' : w.name}</span>
            {TAG[st] && <span className={cn('text-[10px] font-semibold uppercase leading-3 tracking-[0.04em]', tagColor[st])}>{TAG[st]}</span>}
          </Tag>
        )
      })}
      <span
        role="tooltip"
        className="pointer-events-none absolute -left-0.5 bottom-[calc(100%+6px)] z-30 whitespace-nowrap rounded-md bg-surface-inverse px-2.5 py-[7px] text-[13px] font-semibold leading-4 text-ink-inverse opacity-0 shadow-lg transition-opacity duration-100 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {t.name}
        <small className="mt-0.5 block text-[11px] font-normal leading-[14px] opacity-80">{formatRange(t.start, t.end, true)} · from Shift templates</small>
      </span>
    </div>
  )
}

export interface ScheduleDayStackProps {
  day: CalendarDay
  /** Index of `day` in the week, passed back to the callbacks. */
  dayIndex: number
  showNames?: boolean
  onBlockClick?: (dayIndex: number, blockIndex: number) => void
  onWorkerClick?: (dayIndex: number, blockIndex: number, workerIndex: number) => void
  onWorkerDrop?: (from: WorkerRef, to: WorkerRef) => void
  className?: string
}

/**
 * Phones (under 768px): one day's outlines stacked at full width, no hour axis.
 * Pair it with a day picker; each block is the same TemplateBlock the week view uses.
 */
export function ScheduleDayStack({ day, dayIndex, showNames = true, onBlockClick, onWorkerClick, onWorkerDrop, className }: ScheduleDayStackProps) {
  if (!day.blocks.length) {
    return <p className={cn('m-0 rounded-lg border border-dashed border-border-strong p-4 text-center text-body text-ink-muted', className)}>No shifts on {day.label} {day.date}.</p>
  }
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {day.blocks.map((b, bi) => (
        <TemplateBlock
          key={b.template.id ?? `${b.template.name}${bi}`}
          block={b}
          showName={showNames}
          onClick={onBlockClick ? () => onBlockClick(dayIndex, bi) : undefined}
          onWorkerClick={onWorkerClick ? (wi) => onWorkerClick(dayIndex, bi, wi) : undefined}
          onWorkerDrop={onWorkerDrop ? (from, wi) => onWorkerDrop(from, { day: dayIndex, block: bi, worker: wi }) : undefined}
          at={{ day: dayIndex, block: bi }}
        />
      ))}
    </div>
  )
}

/** Legend for the calendar's outline and spot states. */
export function ScheduleCalendarLegend({ review = false, className }: { review?: boolean; className?: string }) {
  const item = (box: string, label: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cn('h-2.5 w-3.5 rounded-[3px] border', box)} />
      {label}
    </span>
  )
  return (
    <div className={cn('flex flex-wrap items-center gap-4 text-caption font-normal text-ink-subtle', className)}>
      {item('border-[1.5px] border-border-strong', 'A shift template. Hover to see its name. Templates run back to back and never overlap.')}
      {review && item('border-dashed border-primary bg-primary-soft', 'Different from last week')}
      {item('border-dashed border-warning bg-warning-soft', 'Open, needs someone')}
      {!review && item('border-danger-border bg-danger-soft', 'Called out')}
    </div>
  )
}
