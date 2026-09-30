import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, AlertCircle, Clock, Pencil, Copy, ClipboardPaste } from 'lucide-react'
import { format, addDays } from 'date-fns'
import { availabilityApi } from '../../api/availability'
import { getMondayOfWeek, toISODateString, DAY_SHORT, DAY_NAMES } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import Modal from '../../components/common/Modal'
import toast from 'react-hot-toast'

interface AvailSlot {
  id: string
  worker_id: string
  worker_name: string
  day_of_week: number
  start_time: string
  end_time: string
  source: 'weekly' | 'template' | 'period' | 'exception' | 'unknown'
}

interface MissingWorker {
  id: string
  name: string
  worker_type: string | null
}

const HOURS = Array.from({ length: 24 }, (_, i) => i.toString().padStart(2, '0') + ':00')

type DaySlot = { enabled: boolean; start: string; end: string }

function formatTime(t: string) {
  const [h, m] = t.split(':')
  const hr = parseInt(h)
  const ampm = hr >= 12 ? 'p' : 'a'
  const hr12 = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr
  return `${hr12}:${m}${ampm}`
}

export default function TeamAvailability() {
  const qc = useQueryClient()
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()))
  const weekEnd = addDays(weekStart, 6)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  // Edit modal state
  const [editWorker, setEditWorker] = useState<{ id: string; name: string } | null>(null)
  const [editSlots, setEditSlots] = useState<Record<number, DaySlot>>({})
  const [copiedSlots, setCopiedSlots] = useState<Record<number, DaySlot> | null>(null)
  const [copiedFrom, setCopiedFrom] = useState<string | null>(null)

  const { data: teamStatus } = useQuery({ queryKey: ['team-availability-status'], queryFn: availabilityApi.teamStatus })

  const { data, isLoading } = useQuery({
    queryKey: ['org-availability', toISODateString(weekStart)],
    queryFn: () => availabilityApi.getOrgAvailability(toISODateString(weekStart)),
  })

  const saveMut = useMutation({
    mutationFn: (payload: { worker_id: string; week_start: string; slots: Array<{ day_of_week: number; start_time: string; end_time: string }> }) =>
      availabilityApi.managerSubmit(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['org-availability'] })
      toast.success('Availability updated')
      setEditWorker(null)
    },
    onError: () => toast.error('Failed to save'),
  })

  const prevWeek = () => setWeekStart((d) => addDays(d, -7))
  const nextWeek = () => setWeekStart((d) => addDays(d, 7))

  if (isLoading) return <PageLoader />

  const slots: AvailSlot[] = data?.availability ?? []
  const missingWorkers: MissingWorker[] = data?.workers_without_availability ?? []

  // Group by worker — include missing workers so they appear in the list
  const workerMap = new Map<string, { name: string; slots: AvailSlot[] }>()
  for (const s of slots) {
    if (!workerMap.has(s.worker_id)) {
      workerMap.set(s.worker_id, { name: s.worker_name, slots: [] })
    }
    workerMap.get(s.worker_id)!.slots.push(s)
  }
  for (const mw of missingWorkers) {
    if (!workerMap.has(mw.id)) {
      workerMap.set(mw.id, { name: mw.name, slots: [] })
    }
  }
  const workers = Array.from(workerMap.entries()).sort((a, b) => a[1].name.localeCompare(b[1].name))

  const openEdit = (workerId: string, workerName: string) => {
    const workerSlots = workerMap.get(workerId)?.slots ?? []
    const base: Record<number, DaySlot> = {}
    for (let i = 0; i < 7; i++) {
      base[i] = { enabled: false, start: '09:00', end: '17:00' }
    }
    for (const s of workerSlots) {
      base[s.day_of_week] = {
        enabled: true,
        start: s.start_time.substring(0, 5),
        end: s.end_time.substring(0, 5),
      }
    }
    setEditSlots(base)
    setEditWorker({ id: workerId, name: workerName })
  }

  const updateSlot = (day: number, field: keyof DaySlot, value: string | boolean) => {
    setEditSlots((prev) => ({ ...prev, [day]: { ...prev[day], [field]: value } }))
  }

  const handleSave = () => {
    if (!editWorker) return
    const payload = {
      worker_id: editWorker.id,
      week_start: toISODateString(weekStart),
      slots: Object.entries(editSlots)
        .filter(([, s]) => s.enabled)
        .map(([day, s]) => ({
          day_of_week: Number(day),
          start_time: s.start.length === 5 ? s.start + ':00' : s.start,
          end_time: s.end.length === 5 ? s.end + ':00' : s.end,
        })),
    }
    saveMut.mutate(payload)
  }

  const copyWorkerSlots = (workerId: string, workerName: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const workerSlots = workerMap.get(workerId)?.slots ?? []
    const base: Record<number, DaySlot> = {}
    for (let i = 0; i < 7; i++) base[i] = { enabled: false, start: '09:00', end: '17:00' }
    for (const s of workerSlots) {
      base[s.day_of_week] = { enabled: true, start: s.start_time.substring(0, 5), end: s.end_time.substring(0, 5) }
    }
    setCopiedSlots(base)
    setCopiedFrom(workerName)
    toast.success(`Copied ${workerName}'s availability`)
  }

  const pasteSlots = () => {
    if (!copiedSlots) return
    setEditSlots({ ...copiedSlots })
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="page-title">Team Availability</h1>
        <p className="text-slate-500 text-sm mt-1">
          Staff keep their own availability up to date (by term). You only get an alert if a change leaves a shift short.
          Click a row to override one week.
        </p>
      </div>

      {teamStatus && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="card p-3">
            <p className="text-2xl font-bold text-green-600">{teamStatus.summary.up_to_date}</p>
            <p className="text-xs text-slate-500">Up to date</p>
          </div>
          <div className="card p-3">
            <p className="text-2xl font-bold text-amber-600">{teamStatus.summary.ending_soon}</p>
            <p className="text-xs text-slate-500">Running out soon — reminded automatically</p>
            <p className="text-xs text-slate-600 mt-1 truncate">
              {teamStatus.workers.filter((w) => w.status === 'ending_soon').map((w) => `${w.name.split(' ')[0]}${w.ends ? ` (${format(new Date(w.ends + 'T00:00:00'), 'MMM d')})` : ''}`).join(', ')}
            </p>
          </div>
          <div className="card p-3">
            <p className="text-2xl font-bold text-red-600">{teamStatus.summary.missing}</p>
            <p className="text-xs text-slate-500">Haven’t set availability</p>
            <p className="text-xs text-slate-600 mt-1 truncate">
              {teamStatus.workers.filter((w) => w.status === 'missing').map((w) => w.name).join(', ')}
            </p>
          </div>
        </div>
      )}

      {/* Week nav */}
      <div className="flex items-center gap-4">
        <button onClick={prevWeek} className="btn-secondary p-2"><ChevronLeft size={18} /></button>
        <h2 className="font-semibold text-slate-800 text-sm">
          {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
        </h2>
        <button onClick={nextWeek} className="btn-secondary p-2"><ChevronRight size={18} /></button>
      </div>

      {/* Missing availability warning */}
      {missingWorkers.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex items-start gap-2">
            <AlertCircle size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-amber-800">
                {missingWorkers.length} employee{missingWorkers.length !== 1 ? 's have' : ' has'} no availability set
              </p>
              <p className="text-xs text-amber-600 mt-1">
                {missingWorkers.map((w) => w.name).join(', ')}
              </p>
              <p className="text-xs text-amber-500 mt-1">
                They get a weekly reminder. Until they set it, the scheduler treats them as available any time — click a name to set it for them.
              </p>
            </div>
          </div>
        </div>
      )}

      {workers.length === 0 && (
        <div className="card p-12 text-center text-slate-400">
          <Clock size={32} className="mx-auto mb-2 text-slate-300" />
          <p className="font-medium">No workers in your organisation yet</p>
          <p className="text-sm mt-1">Add employees first, then they can set their availability.</p>
        </div>
      )}

      {/* Desktop calendar grid */}
      {workers.length > 0 && (
        <>
        <div className="card overflow-hidden hidden sm:block">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider w-40">Employee</th>
                  {days.map((d, i) => (
                    <th key={i} className="text-center px-2 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      <span className="block">{DAY_SHORT[i]}</span>
                      <span className={`block text-sm font-bold mt-0.5 ${toISODateString(d) === toISODateString(new Date()) ? 'text-brand-600' : 'text-slate-700'}`}>
                        {format(d, 'd')}
                      </span>
                    </th>
                  ))}
                  <th className="px-2 py-3 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workers.map(([workerId, { name, slots: workerSlots }]) => (
                  <tr key={workerId} className="hover:bg-slate-50 cursor-pointer group" onClick={() => openEdit(workerId, name)}>
                    <td className="px-4 py-3 text-sm font-medium text-slate-800 whitespace-nowrap">{name}</td>
                    {days.map((_, dayIdx) => {
                      const daySlots = workerSlots.filter((s) => s.day_of_week === dayIdx)
                      return (
                        <td key={dayIdx} className="px-2 py-2 text-center">
                          {daySlots.length === 0 ? (
                            <span className="text-slate-300 text-xs">—</span>
                          ) : (
                            <div className="space-y-0.5">
                              {daySlots.map((s, si) => (
                                <div
                                  key={si}
                                  className={`text-xs rounded px-1.5 py-0.5 font-medium ${
                                    s.source !== 'weekly'
                                      ? 'bg-brand-50 text-brand-600 border border-dashed border-brand-200'
                                      : 'bg-green-50 text-green-700'
                                  }`}
                                  title={s.source !== 'weekly' ? 'Their own availability' : 'Manager override for this week'}
                                >
                                  {formatTime(s.start_time)}–{formatTime(s.end_time)}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      )
                    })}
                    <td className="px-2 py-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={(e) => copyWorkerSlots(workerId, name, e)}
                          title="Copy availability"
                          className="p-0.5 text-slate-300 hover:text-brand-500 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Copy size={13} />
                        </button>
                        <Pencil size={14} className="text-slate-300 group-hover:text-brand-500 transition-colors" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-green-50 border border-green-200" /> Manager override (this week)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block w-3 h-3 rounded bg-brand-50 border border-dashed border-brand-200" /> Their own availability
            </span>
          </div>
        </div>

        {/* Mobile: stacked per worker */}
        <div className="sm:hidden space-y-3">
          {workers.map(([workerId, { name, slots: workerSlots }]) => (
            <div key={workerId} className="card overflow-hidden cursor-pointer" onClick={() => openEdit(workerId, name)}>
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                <p className="font-semibold text-slate-800 text-sm">{name}</p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => copyWorkerSlots(workerId, name, e)}
                    title="Copy availability"
                    className="text-slate-400 hover:text-brand-500 transition-colors"
                  >
                    <Copy size={14} />
                  </button>
                  <Pencil size={14} className="text-slate-400" />
                </div>
              </div>
              <div className="p-3 space-y-1.5">
                {days.map((d, dayIdx) => {
                  const daySlots = workerSlots.filter((s) => s.day_of_week === dayIdx)
                  if (daySlots.length === 0) return null
                  return (
                    <div key={dayIdx} className="flex items-center gap-2">
                      <span className={`text-xs font-semibold w-8 ${toISODateString(d) === toISODateString(new Date()) ? 'text-brand-600' : 'text-slate-500'}`}>
                        {DAY_SHORT[dayIdx]}
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {daySlots.map((s, si) => (
                          <span
                            key={si}
                            className={`text-xs rounded px-1.5 py-0.5 font-medium ${
                              s.source !== 'weekly'
                                ? 'bg-brand-50 text-brand-600 border border-dashed border-brand-200'
                                : 'bg-green-50 text-green-700'
                            }`}
                          >
                            {formatTime(s.start_time)}–{formatTime(s.end_time)}
                          </span>
                        ))}
                      </div>
                    </div>
                  )
                })}
                {workerSlots.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-2">No availability — tap to set</p>
                )}
              </div>
            </div>
          ))}
        </div>
        </>
      )}

      {/* Edit Availability Modal */}
      <Modal
        isOpen={!!editWorker}
        onClose={() => setEditWorker(null)}
        title={`Edit Availability — ${editWorker?.name ?? ''}`}
        size="lg"
      >
        <p className="text-sm text-slate-500 mb-4">
          Week of {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
        </p>
        {copiedSlots && copiedFrom && copiedFrom !== editWorker?.name && (
          <div className="flex items-center justify-between bg-brand-50 border border-brand-200 rounded-lg px-3 py-2 mb-4">
            <span className="text-sm text-brand-700 flex items-center gap-1.5">
              <ClipboardPaste size={14} />
              <strong>{copiedFrom}</strong>'s availability copied
            </span>
            <button onClick={pasteSlots} className="text-sm font-semibold text-brand-600 hover:text-brand-800">
              Paste
            </button>
          </div>
        )}
        <div className="space-y-2">
          {Array.from({ length: 7 }, (_, i) => i).map((day) => {
            const slot = editSlots[day]
            if (!slot) return null
            return (
              <div key={day} className={`flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 p-3 rounded-lg border transition-colors ${slot.enabled ? 'bg-green-50/50 border-green-200' : 'bg-slate-50 border-slate-100'}`}>
                <label className="flex items-center gap-2 sm:w-28 shrink-0 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={slot.enabled}
                    onChange={(e) => updateSlot(day, 'enabled', e.target.checked)}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className={`text-sm font-medium ${slot.enabled ? 'text-slate-800' : 'text-slate-400'}`}>
                    {DAY_NAMES[day]}
                  </span>
                </label>
                {slot.enabled && (
                  <div className="flex items-center gap-2 flex-1">
                    <select
                      value={slot.start}
                      onChange={(e) => updateSlot(day, 'start', e.target.value)}
                      className="input text-sm py-1.5 flex-1"
                    >
                      {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                    <span className="text-slate-400 text-sm">to</span>
                    <select
                      value={slot.end}
                      onChange={(e) => updateSlot(day, 'end', e.target.value)}
                      className="input text-sm py-1.5 flex-1"
                    >
                      {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        <div className="flex gap-2 pt-4">
          <button onClick={handleSave} disabled={saveMut.isPending} className="btn-primary flex-1 justify-center">
            {saveMut.isPending ? 'Saving…' : 'Save Availability'}
          </button>
          <button onClick={() => setEditWorker(null)} className="btn-secondary">Cancel</button>
        </div>
      </Modal>
    </div>
  )
}
