import { useState } from 'react'
import { ScheduleCalendar, ScheduleDayStack, type CalendarDay, type WorkerRef } from '../../ui'
import { fitHourHeight } from '../../lib/calendar'

export interface WeekCalendarProps {
  days: CalendarDay[]
  now?: number
  showNames: boolean
  onWorkerClick: (day: number, block: number, worker: number) => void
  onWorkerDrop?: (from: WorkerRef, to: WorkerRef) => void
}

/**
 * The hour-by-hour week (ScheduleCalendar) from 768px up; under that, a day picker and that day's outlines stacked
 * (IMPLEMENTATION.md 3b). Used by the Schedule builder and the Review a built week screen.
 */
export default function WeekCalendar({ days, now, showNames, onWorkerClick, onWorkerDrop }: WeekCalendarProps) {
  const [phoneDay, setPhoneDay] = useState(() => (new Date().getDay() + 6) % 7)
  return (
    <>
      <div className="hidden md:block">
        <ScheduleCalendar days={days} now={now} showNames={showNames} hourHeight={fitHourHeight(days)} onWorkerClick={onWorkerClick} onWorkerDrop={onWorkerDrop} />
      </div>
      <div className="flex flex-col gap-3 md:hidden">
        <div role="group" aria-label="Day" className="grid grid-cols-7 gap-1">
          {days.map((d, i) => (
            <button
              key={d.label} type="button" aria-pressed={i === phoneDay} onClick={() => setPhoneDay(i)}
              className={`flex h-12 flex-col items-center justify-center rounded-md text-caption ${i === phoneDay ? 'bg-primary text-on-primary' : d.isToday ? 'bg-primary-soft text-primary-soft-ink' : 'bg-surface-subtle text-ink-muted'}`}
            >
              {d.label}<b className="text-body tabular">{d.date}</b>
            </button>
          ))}
        </div>
        <ScheduleDayStack day={days[phoneDay]} dayIndex={phoneDay} onWorkerClick={onWorkerClick} />
      </div>
    </>
  )
}

/** Toggle that shows template names on every outline (touch screens can't hover). Same as the story's. */
export function ShowNamesSwitch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)} className="inline-flex h-8 items-center gap-2 px-1 text-small font-medium text-ink-muted">
      <span aria-hidden className={`relative h-[18px] w-[30px] rounded-full transition-colors ${on ? 'bg-primary' : 'bg-border-strong'}`}>
        <span className={`absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-transform ${on ? 'translate-x-3' : ''}`} />
      </span>
      Show shift names
    </button>
  )
}
