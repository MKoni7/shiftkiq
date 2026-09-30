import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { addDays, addMonths, startOfMonth, endOfMonth, getDay, format } from 'date-fns'
import { ChevronLeft, ChevronRight, ClipboardEdit } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { useAuthStore } from '../../store/authStore'
import { getMondayOfWeek, toISODateString, formatTime, DAY_SHORT } from '../../lib/utils'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import toast from 'react-hot-toast'

export default function MySchedule() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()))
  const [viewRange, setViewRange] = useState<'1w' | '2w' | '1m'>('1w')
  const [handoverShift, setHandoverShift] = useState<{ id: string; notes: string } | null>(null)

  // Month view: pad to full calendar weeks
  const monthDate = viewRange === '1m' ? startOfMonth(weekStart) : weekStart
  const monthStart = viewRange === '1m' ? getMondayOfWeek(monthDate) : weekStart
  const monthEnd = viewRange === '1m' ? (() => {
    const lastDay = endOfMonth(monthDate)
    const dow = getDay(lastDay)
    return dow === 0 ? lastDay : addDays(lastDay, 7 - dow)
  })() : null

  const rangeStart = viewRange === '1m' ? monthStart : weekStart
  const rangeEnd = viewRange === '1m'
    ? monthEnd!
    : viewRange === '2w'
      ? addDays(weekStart, 13)
      : addDays(weekStart, 6)
  const weekEnd = rangeEnd
  const currentMonth = viewRange === '1m' ? monthDate.getMonth() : -1

  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts', toISODateString(rangeStart), toISODateString(rangeEnd)],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(rangeStart), week_end: toISODateString(weekEnd) }),
  })

  const submitHandover = useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => shiftsApi.submitHandover(id, notes),
    onSuccess: () => { toast.success('Handover notes saved'); qc.invalidateQueries({ queryKey: ['shifts'] }); setHandoverShift(null) },
    onError: () => toast.error('Failed to save handover notes'),
  })

  const myShifts = shifts.filter((s) => s.assigned_to === user?.id)

  const dayCount = Math.round((rangeEnd.getTime() - rangeStart.getTime()) / 86400000) + 1
  const days = Array.from({ length: dayCount }, (_, i) => addDays(rangeStart, i))

  const prev = () => setWeekStart((d) => viewRange === '1m' ? getMondayOfWeek(addMonths(d, -1)) : addDays(d, viewRange === '2w' ? -14 : -7))
  const next = () => setWeekStart((d) => viewRange === '1m' ? getMondayOfWeek(addMonths(d, 1)) : addDays(d, viewRange === '2w' ? 14 : 7))

  return (
    <div className="space-y-6">
      {/* Week nav */}
      <div className="flex items-center gap-4 flex-wrap">
        <div className="flex items-center gap-2">
          <button onClick={prev} className="p-1.5 rounded hover:bg-slate-100"><ChevronLeft size={18} /></button>
          <span className="text-sm font-medium text-slate-700 min-w-[180px] text-center">
            {viewRange === '1m' ? format(monthDate, 'MMMM yyyy') : `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d, yyyy')}`}
          </span>
          <button onClick={next} className="p-1.5 rounded hover:bg-slate-100"><ChevronRight size={18} /></button>
        </div>
        <button
          className="btn-secondary text-xs"
          onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
        >
          This Week
        </button>
        <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
          {(['1w', '2w', '1m'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setViewRange(r)}
              className={`px-2.5 py-1.5 font-medium transition-colors ${
                viewRange === r ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {r === '1w' ? '1 Week' : r === '2w' ? '2 Weeks' : 'Month'}
            </button>
          ))}
        </div>
      </div>

      {/* Schedule grid */}
      {viewRange === '1m' ? (
        /* ── Month view: proper 7-col calendar ── */
        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200">
            {DAY_SHORT.map((d) => (
              <div key={d} className="px-2 py-2.5 text-center text-xs font-semibold text-slate-400 uppercase tracking-wide border-r border-slate-100 last:border-r-0">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day, i) => {
              const dateStr = toISODateString(day)
              const dayShifts = myShifts.filter((s) => s.date === dateStr)
              const isToday = dateStr === toISODateString(new Date())
              const isOutside = day.getMonth() !== currentMonth
              return (
                <div
                  key={dateStr}
                  className={`border-r border-b border-slate-100 last:border-r-0 p-1.5 min-h-[100px] ${
                    isOutside ? 'bg-slate-50/60' : ''
                  }`}
                >
                  <div className="mb-1">
                    <span className={`text-xs font-bold w-6 h-6 inline-flex items-center justify-center rounded-full ${
                      isToday ? 'bg-brand-600 text-white' : isOutside ? 'text-slate-300' : 'text-slate-600'
                    }`}>
                      {format(day, 'd')}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {dayShifts.slice(0, 2).map((shift) => (
                      <div key={shift.id} className="bg-brand-50 border border-brand-200 rounded px-1.5 py-0.5 text-[10px] leading-tight">
                        <p className="font-semibold text-brand-700">
                          {formatTime(shift.start_time)}–{formatTime(shift.end_time)}
                        </p>
                        <p className="text-brand-600 truncate">{shift.worker_type_name}</p>
                      </div>
                    ))}
                    {dayShifts.length > 2 && (
                      <p className="text-[9px] text-slate-400 font-medium px-1">+{dayShifts.length - 2} more</p>
                    )}
                    {dayShifts.length === 0 && !isOutside && (
                      <p className="text-center text-slate-300 text-[10px] pt-1">Off</p>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        /* ── Week / 2-week view: original column layout ── */
        <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0">
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(90px, 1fr))` }}>
          {days.map((day, i) => {
            const dateStr = toISODateString(day)
            const dayShifts = myShifts.filter((s) => s.date === dateStr)
            const isToday = dateStr === toISODateString(new Date())
            return (
              <div key={dateStr} className={`card p-3 min-h-[140px] ${isToday ? 'ring-2 ring-brand-500' : ''}`}>
                <div className="text-center mb-2">
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{DAY_SHORT[i % 7]}</p>
                  <p className={`text-lg font-bold ${isToday ? 'text-brand-600' : 'text-slate-700'}`}>
                    {format(day, 'd')}
                  </p>
                </div>
                <div className="space-y-1.5">
                  {dayShifts.map((shift) => (
                    <div key={shift.id} className="bg-brand-50 border border-brand-200 rounded p-1.5 text-xs">
                      <p className="font-semibold text-brand-700">
                        {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                      </p>
                      <p className="text-brand-600 truncate">{shift.worker_type_name}</p>
                      <div className="flex items-center justify-between mt-1">
                        <Badge status={shift.status} />
                        {shift.status === 'completed' || shift.status === 'assigned' ? (
                          <button
                            onClick={() => setHandoverShift({ id: shift.id, notes: shift.handover_notes ?? '' })}
                            className="text-brand-600 hover:text-brand-800"
                            title="Handover notes"
                          >
                            <ClipboardEdit size={12} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                  {dayShifts.length === 0 && (
                    <p className="text-center text-slate-300 text-xs pt-2">Off</p>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        </div>
      )}

      {/* Summary */}
      <div className="card p-4 flex flex-wrap gap-4 sm:gap-6 text-sm">
        <div><span className="text-slate-500">Shifts: </span><strong>{myShifts.length}</strong></div>
        <div><span className="text-slate-500">Total hours: </span><strong>{myShifts.reduce((a, s) => a + s.duration_hours, 0).toFixed(1)}h</strong></div>
      </div>

      {/* Handover modal */}
      <Modal
        isOpen={!!handoverShift}
        onClose={() => setHandoverShift(null)}
        title="Handover Notes"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-500">Leave notes for the next person covering this shift.</p>
          <textarea
            className="input w-full h-28 resize-none"
            placeholder="Any important notes, tasks left incomplete, or things to watch out for..."
            value={handoverShift?.notes ?? ''}
            onChange={(e) => setHandoverShift((h) => h ? { ...h, notes: e.target.value } : null)}
          />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setHandoverShift(null)}>Cancel</button>
            <button
              className="btn-primary"
              onClick={() => handoverShift && submitHandover.mutate(handoverShift)}
              disabled={submitHandover.isPending}
            >
              {submitHandover.isPending ? 'Saving...' : 'Save Notes'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
