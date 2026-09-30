import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { CalendarDays, CalendarX, CheckCircle2, Clock, Pencil, Plus, Trash2, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import { availabilityApi } from '../../api/availability'
import type { AvailabilityPeriod, Impact, PeriodInput } from '../../api/availability'
import { errorMessage } from '../../api/schedule'
import { DAY_NAMES } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import Modal from '../../components/common/Modal'

const HOURS = Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`).concat(['23:59'])
const NAME_PRESETS = ['Fall term', 'Winter term', 'Summer', 'Exam season', 'Ongoing']

type DaySlot = { on: boolean; start: string; end: string }
const emptyWeek = (): DaySlot[] => Array.from({ length: 7 }, () => ({ on: false, start: '09:00', end: '17:00' }))

const fmt = (d: string) => format(parseISO(d), 'MMM d, yyyy')
const short = (d: string) => format(parseISO(d), 'MMM d')

function weekFromPeriod(p?: AvailabilityPeriod): DaySlot[] {
  const w = emptyWeek()
  p?.slots.forEach((s) => { w[s.day_of_week] = { on: true, start: s.start_time.slice(0, 5), end: s.end_time.slice(0, 5) } })
  return w
}

function summary(p: AvailabilityPeriod) {
  if (p.slots.length === 0) return 'Not available any day'
  return p.slots
    .slice()
    .sort((a, b) => a.day_of_week - b.day_of_week)
    .map((s) => `${DAY_NAMES[s.day_of_week].slice(0, 3)} ${s.start_time}–${s.end_time}`)
    .join(' · ')
}

function ImpactNote({ impact }: { impact?: Impact }) {
  if (!impact?.manager_alerted) return null
  return (
    <p className="text-xs text-amber-700">
      Heads up: your manager was notified because this leaves a shift short-staffed.
    </p>
  )
}

export default function AvailabilityPage() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['availability-periods'], queryFn: () => availabilityApi.listPeriods() })
  const { data: exceptions = [] } = useQuery({ queryKey: ['availability-exceptions'], queryFn: () => availabilityApi.listExceptions() })

  const [editing, setEditing] = useState<AvailabilityPeriod | 'new' | null>(null)
  const [name, setName] = useState('Fall term')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [noEnd, setNoEnd] = useState(false)
  const [week, setWeek] = useState<DaySlot[]>(emptyWeek())
  const [lastImpact, setLastImpact] = useState<Impact | undefined>()

  const [xStart, setXStart] = useState('')
  const [xEnd, setXEnd] = useState('')
  const [xReason, setXReason] = useState('')

  const earliest = data?.earliest_change_date ?? format(new Date(), 'yyyy-MM-dd')
  const today = format(new Date(), 'yyyy-MM-dd')

  const { current, upcoming } = useMemo(() => {
    const periods = data?.periods ?? []
    const active = periods.filter((p) => !p.end_date || p.end_date >= today)
    return {
      current: active.filter((p) => p.start_date <= today),
      upcoming: active.filter((p) => p.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    }
  }, [data, today])

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['availability-periods'] })
    qc.invalidateQueries({ queryKey: ['availability-exceptions'] })
  }

  const openEditor = (p: AvailabilityPeriod | 'new') => {
    if (p === 'new') {
      const base = current[0] ?? upcoming[upcoming.length - 1]
      setName(NAME_PRESETS[0])
      setStart(earliest)
      setEnd('')
      setNoEnd(false)
      setWeek(weekFromPeriod(base))
    } else {
      setName(p.name)
      setStart(p.start_date < earliest ? earliest : p.start_date)
      setEnd(p.end_date ?? '')
      setNoEnd(!p.end_date)
      setWeek(weekFromPeriod(p))
    }
    setEditing(p)
  }

  const payload = (): PeriodInput => ({
    name,
    start_date: start,
    end_date: noEnd || !end ? null : end,
    slots: week
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.on)
      .map(({ d, i }) => ({ day_of_week: i, start_time: d.start, end_time: d.end })),
  })

  const saveMut = useMutation({
    mutationFn: () =>
      editing && editing !== 'new'
        ? availabilityApi.updatePeriod(editing.id, payload())
        : availabilityApi.createPeriod(payload()),
    onSuccess: (res) => {
      toast.success(res.notice ?? 'Availability saved')
      setLastImpact(res.impact)
      setEditing(null)
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e, 'Could not save availability')),
  })

  const deleteMut = useMutation({
    mutationFn: availabilityApi.deletePeriod,
    onSuccess: (res) => { toast.success(res.notice ?? 'Removed'); setLastImpact(res.impact); refresh() },
    onError: (e) => toast.error(errorMessage(e, 'Could not remove')),
  })

  const addExceptionMut = useMutation({
    mutationFn: () => availabilityApi.createException({ start_date: xStart, end_date: xEnd || xStart, reason: xReason || undefined }),
    onSuccess: (res) => {
      toast.success('Saved — you won’t be scheduled those days')
      setLastImpact(res.impact)
      setXStart(''); setXEnd(''); setXReason('')
      refresh()
    },
    onError: (e) => toast.error(errorMessage(e, 'Could not save')),
  })

  const deleteExceptionMut = useMutation({
    mutationFn: availabilityApi.deleteException,
    onSuccess: () => { toast.success('Removed'); refresh() },
  })

  if (isLoading || !data) return <PageLoader />

  const status = data.status
  const setDay = (i: number, patch: Partial<DaySlot>) => setWeek((w) => w.map((d, j) => (j === i ? { ...d, ...patch } : d)))

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Status */}
      {status.status === 'up_to_date' && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-green-50 border border-green-200">
          <CheckCircle2 size={18} className="text-green-600 mt-0.5 shrink-0" />
          <div className="text-sm text-green-800">
            <p className="font-medium">Your availability is up to date</p>
            {status.current && (
              <p className="text-green-700">
                Using “{status.current.name}”{status.current.end_date ? ` until ${fmt(status.current.end_date)}` : ''}.
              </p>
            )}
          </div>
        </div>
      )}
      {status.status === 'ending_soon' && status.ends && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200">
          <AlertTriangle size={18} className="text-amber-600 mt-0.5 shrink-0" />
          <div className="text-sm text-amber-800 flex-1">
            <p className="font-medium">Your availability ends {fmt(status.ends)}</p>
            <p>Add what comes next so you keep getting shifts.</p>
          </div>
          <button className="btn-primary text-sm" onClick={() => openEditor('new')}>Set next term</button>
        </div>
      )}
      {status.status === 'missing' && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200">
          <AlertTriangle size={18} className="text-red-600 mt-0.5 shrink-0" />
          <div className="text-sm text-red-800 flex-1">
            <p className="font-medium">You haven’t set your availability</p>
            <p>Tell your manager when you can work — it takes a minute.</p>
          </div>
          <button className="btn-primary text-sm" onClick={() => openEditor('new')}>Set availability</button>
        </div>
      )}
      <ImpactNote impact={lastImpact} />

      {/* Periods */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2"><CalendarDays size={16} /> When I can work</h2>
            <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
              <Clock size={12} /> Changes apply from {fmt(earliest)} so the next {data.lock_days} days of schedules stay the same.
            </p>
          </div>
          <button className="btn-secondary text-sm flex items-center gap-1.5" onClick={() => openEditor('new')}>
            <Plus size={14} /> Add
          </button>
        </div>

        {[...current, ...upcoming].length === 0 && (
          <div className="card p-6 text-center text-sm text-slate-500">Nothing set yet.</div>
        )}
        {[...current, ...upcoming].map((p) => (
          <div key={p.id} className="card p-4 flex items-start gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium text-slate-800">{p.name}</p>
                <span className={`text-[11px] px-1.5 py-0.5 rounded font-medium ${p.start_date <= today ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                  {p.start_date <= today ? 'Now' : 'Upcoming'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {short(p.start_date)} – {p.end_date ? fmt(p.end_date) : 'no end date'}
              </p>
              <p className="text-sm text-slate-600 mt-2">{summary(p)}</p>
            </div>
            <div className="flex gap-1">
              <button className="btn-secondary p-2" title="Edit" onClick={() => openEditor(p)}><Pencil size={14} /></button>
              <button className="btn-secondary p-2 text-red-600" title="Remove" onClick={() => deleteMut.mutate(p.id)}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
      </section>

      {/* Can't-work dates */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2"><CalendarX size={16} /> Dates I can’t work</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Exams, trips, appointments — no approval needed. For anything before {fmt(earliest)}, send a time-off request instead.
          </p>
        </div>
        <div className="card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="label">From</label>
            <input type="date" className="input" min={earliest} value={xStart} onChange={(e) => setXStart(e.target.value)} />
          </div>
          <div>
            <label className="label">To</label>
            <input type="date" className="input" min={xStart || earliest} value={xEnd} onChange={(e) => setXEnd(e.target.value)} />
          </div>
          <div>
            <label className="label">Reason (optional)</label>
            <input className="input" placeholder="e.g. Exams" value={xReason} onChange={(e) => setXReason(e.target.value)} />
          </div>
          <button className="btn-primary justify-center" disabled={!xStart || addExceptionMut.isPending} onClick={() => addExceptionMut.mutate()}>
            {addExceptionMut.isPending ? 'Saving…' : 'Add dates'}
          </button>
        </div>
        {exceptions.map((x) => (
          <div key={x.id} className="flex items-center gap-3 px-4 py-2.5 rounded-lg border border-slate-200 bg-white text-sm">
            <CalendarX size={14} className="text-slate-400" />
            <span className="text-slate-700">
              {x.start_date === x.end_date ? fmt(x.start_date) : `${short(x.start_date)} – ${fmt(x.end_date)}`}
            </span>
            {x.reason && <span className="text-slate-500">· {x.reason}</span>}
            <button className="ml-auto text-slate-400 hover:text-red-600" onClick={() => deleteExceptionMut.mutate(x.id)}><Trash2 size={14} /></button>
          </div>
        ))}
      </section>

      {/* Editor */}
      <Modal isOpen={editing !== null} onClose={() => setEditing(null)} size="lg" title={editing === 'new' ? 'Add availability' : 'Edit availability'}>
        <div className="space-y-4">
          <div>
            <label className="label">Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {NAME_PRESETS.map((n) => (
                <button key={n} type="button" onClick={() => { setName(n); if (n === 'Ongoing') setNoEnd(true) }}
                  className={`text-xs px-2 py-1 rounded-full border ${name === n ? 'bg-brand-600 text-white border-brand-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Starts</label>
              <input type="date" className="input" min={earliest} value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div>
              <label className="label">Ends</label>
              <input type="date" className="input" min={start} value={end} disabled={noEnd} onChange={(e) => setEnd(e.target.value)} />
              <label className="flex items-center gap-1.5 mt-1.5 text-xs text-slate-600">
                <input type="checkbox" checked={noEnd} onChange={(e) => setNoEnd(e.target.checked)} className="accent-brand-600" /> No end date
              </label>
            </div>
          </div>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {DAY_NAMES.map((day, i) => (
              <div key={day} className="flex items-center gap-3 px-3 py-2.5 flex-wrap">
                <label className="flex items-center gap-2 w-32 cursor-pointer">
                  <input type="checkbox" className="w-4 h-4 accent-brand-600" checked={week[i].on} onChange={() => setDay(i, { on: !week[i].on })} />
                  <span className={`text-sm font-medium ${week[i].on ? 'text-slate-800' : 'text-slate-400'}`}>{day}</span>
                </label>
                {week[i].on ? (
                  <div className="flex items-center gap-2">
                    <select className="input w-24 text-sm" value={week[i].start} onChange={(e) => setDay(i, { start: e.target.value })}>
                      {HOURS.slice(0, 24).map((h) => <option key={h}>{h}</option>)}
                    </select>
                    <span className="text-slate-400 text-sm">to</span>
                    <select className="input w-24 text-sm" value={week[i].end} onChange={(e) => setDay(i, { end: e.target.value })}>
                      {HOURS.filter((h) => h > week[i].start).map((h) => <option key={h} value={h}>{h === '23:59' ? 'close' : h}</option>)}
                    </select>
                  </div>
                ) : (
                  <span className="text-sm text-slate-400 italic">Can’t work</span>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn-primary" disabled={!start || saveMut.isPending} onClick={() => saveMut.mutate()}>
              {saveMut.isPending ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
