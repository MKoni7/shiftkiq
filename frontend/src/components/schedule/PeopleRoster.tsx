import { Fragment, useMemo, useState } from 'react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { format, isSameDay } from 'date-fns'
import { AlertTriangle, Plus, Thermometer, Trash2, UserX, X } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { usersApi } from '../../api/users'
import { availabilityApi } from '../../api/availability'
import { errorMessage } from '../../api/schedule'
import { getMondayOfWeek, toISODateString } from '../../lib/utils'
import type { Shift, User } from '../../types'
import { showErrorToast, showToast } from '../../lib/toast'

/** "09:00:00" → "9a", "15:30:00" → "3:30p" */
function t(s: string) {
  const [hStr, mStr] = s.split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  const suffix = h >= 12 && h < 24 ? 'p' : 'a'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${m ? `:${mStr}` : ''}${suffix}`
}

function hoursOf(s: Shift) {
  const [sh, sm] = s.start_time.split(':').map(Number)
  const [eh, em] = s.end_time.split(':').map(Number)
  let mins = eh * 60 + em - (sh * 60 + sm)
  if (mins <= 0) mins += 24 * 60
  return mins / 60
}

function initials(name: string) {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()
}

const FALLBACK = '#6366f1'

/** Soft background + strong left border in the role's colour. */
function chipStyle(color: string | null | undefined) {
  const c = color || FALLBACK
  return { backgroundColor: `${c}14`, borderLeft: `3px solid ${c}` }
}

type OpenSpot = { key: string; shift: Shift | null; sample: Shift; missing: number }

interface Props {
  days: Date[]
  shifts: Shift[]
}

/**
 * Staff-by-day roster: one row per person, one column per day, like a paper
 * schedule on the break-room wall. Open spots sit in their own row at the top.
 */
export default function PeopleRoster({ days, shifts }: Props) {
  const qc = useQueryClient()
  const [menu, setMenu] = useState<{ shift: Shift } | null>(null)
  const [assigning, setAssigning] = useState<OpenSpot | null>(null)

  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: usersApi.list })

  // Everyone's availability for each week shown (to grey out days they can't work)
  const weekStarts = useMemo(
    () => Array.from(new Set(days.map((d) => toISODateString(getMondayOfWeek(d))))),
    [days],
  )
  const availQueries = useQueries({
    queries: weekStarts.map((ws) => ({
      queryKey: ['org-availability', ws],
      queryFn: () => availabilityApi.getOrgAvailability(ws),
    })),
  })
  const available = useMemo(() => {
    // `${workerId}|${dateISO}` → true when they have any availability that day
    const set = new Set<string>()
    const known = new Set<string>()
    availQueries.forEach((q, i) => {
      const data = q.data as { availability: Array<{ worker_id: string; day_of_week: number }>; workers_without_availability: Array<{ id: string }> } | undefined
      if (!data) return
      const monday = new Date(weekStarts[i] + 'T00:00:00')
      data.availability.forEach((a) => {
        const d = new Date(monday)
        d.setDate(monday.getDate() + a.day_of_week)
        set.add(`${a.worker_id}|${toISODateString(d)}`)
      })
      const unknown = new Set(data.workers_without_availability.map((w) => w.id))
      users.forEach((u) => { if (!unknown.has(u.id)) known.add(`${u.id}|${weekStarts[i]}`) })
    })
    return { set, known }
  }, [availQueries, weekStarts, users])

  const canWork = (userId: string, date: Date) => {
    const ws = toISODateString(getMondayOfWeek(date))
    if (!available.known.has(`${userId}|${ws}`)) return true // nothing on file → don't grey out
    return available.set.has(`${userId}|${toISODateString(date)}`)
  }

  const staff = useMemo(() => {
    const scheduledIds = new Set(shifts.map((s) => s.assigned_to).filter(Boolean))
    return users
      .filter((u) => u.is_active && (u.is_schedulable || scheduledIds.has(u.id)))
      .sort((a, b) => a.first_name.localeCompare(b.first_name))
  }, [users, shifts])

  const byCell = useMemo(() => {
    const m = new Map<string, Shift[]>()
    shifts.forEach((s) => {
      if (!s.assigned_to) return
      const k = `${s.assigned_to}|${s.date}`
      m.set(k, [...(m.get(k) ?? []), s].sort((a, b) => a.start_time.localeCompare(b.start_time)))
    })
    return m
  }, [shifts])

  // Open spots per day: unassigned rows + positions a multi-person shift still needs
  const openByDay = useMemo(() => {
    const m = new Map<string, OpenSpot[]>()
    const groups = new Map<string, Shift[]>()
    shifts.forEach((s) => {
      if (s.status === 'cancelled') return
      const k = s.template_id
        ? `${s.template_id}|${s.date}|${s.worker_type_id}`
        : `${s.title}|${s.date}|${s.start_time}|${s.end_time}|${s.worker_type_id}`
      groups.set(k, [...(groups.get(k) ?? []), s])
    })
    groups.forEach((rows, k) => {
      const need = Math.max(...rows.map((r) => r.required_count || 1), rows.length)
      const filled = rows.filter((r) => r.assigned_to).length
      const missing = need - filled
      if (missing <= 0) return
      const free = rows.find((r) => !r.assigned_to) ?? null
      const spot: OpenSpot = { key: k, shift: free, sample: rows[0], missing }
      m.set(rows[0].date, [...(m.get(rows[0].date) ?? []), spot].sort((a, b) => a.sample.start_time.localeCompare(b.sample.start_time)))
    })
    return m
  }, [shifts])

  const weekHours = useMemo(() => {
    const m = new Map<string, number>()
    shifts.forEach((s) => { if (s.assigned_to) m.set(s.assigned_to, (m.get(s.assigned_to) ?? 0) + hoursOf(s)) })
    return m
  }, [shifts])

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['shifts'] })
    qc.invalidateQueries({ queryKey: ['compliance'] })
  }

  const assignMut = useMutation({
    mutationFn: ({ shiftId, userId }: { shiftId: string; userId: string }) => shiftsApi.addPerson(shiftId, userId),
    onSuccess: () => { showToast('Assigned'); setAssigning(null); refresh() },
    onError: (e) => showErrorToast(errorMessage(e, 'Could not assign')),
  })
  const pickupMut = useMutation({
    mutationFn: (id: string) => shiftsApi.openForPickup(id),
    onSuccess: () => { showToast('Opened for pickup — qualified staff notified'); setMenu(null); refresh() },
  })
  const sickMut = useMutation({
    mutationFn: (id: string) => shiftsApi.sickCall(id),
    onSuccess: () => { showToast('Sick call logged'); setMenu(null); refresh() },
  })
  const removeMut = useMutation({
    mutationFn: (id: string) => shiftsApi.remove(id),
    onSuccess: () => { showToast('Shift removed'); setMenu(null); refresh() },
  })

  const today = new Date()
  const totalOpen = Array.from(openByDay.values()).flat().reduce((n, s) => n + s.missing, 0)
  const colMin = days.length > 7 ? 92 : 118
  const cols = `190px repeat(${days.length}, minmax(${colMin}px, 1fr)) 76px`

  return (
    <div className="card overflow-x-auto">
      <div style={{ gridTemplateColumns: cols, minWidth: `${190 + days.length * colMin + 76}px` }} className="grid w-full text-sm">
        {/* Header */}
        <div className="sticky left-0 z-10 bg-white px-4 py-3 border-b border-slate-200 text-xs font-semibold text-slate-400 uppercase tracking-wide">Team</div>
        {days.map((d) => {
          const isToday = isSameDay(d, today)
          return (
            <div key={d.toISOString()} className={`px-2 py-2 border-b border-l border-slate-100 text-center ${isToday ? 'bg-brand-50' : ''}`}>
              <p className={`text-[11px] font-semibold uppercase ${isToday ? 'text-brand-600' : 'text-slate-400'}`}>{format(d, 'EEE')}</p>
              <p className={`text-base font-bold ${isToday ? 'text-brand-700' : 'text-slate-700'}`}>{format(d, 'd')}</p>
            </div>
          )
        })}
        <div className="px-2 py-3 border-b border-l border-slate-100 text-center text-xs font-semibold text-slate-400 uppercase">Hours</div>

        {/* Open spots row */}
        <div className="sticky left-0 z-10 bg-amber-50 px-4 py-2.5 border-b border-amber-100 flex items-center gap-2">
          <AlertTriangle size={14} className="text-amber-500" />
          <div>
            <p className="font-semibold text-amber-800 text-sm">Open spots</p>
            <p className="text-[11px] text-amber-600">{totalOpen === 0 ? 'All covered' : `${totalOpen} to fill`}</p>
          </div>
        </div>
        {days.map((d) => {
          const spots = openByDay.get(toISODateString(d)) ?? []
          return (
            <div key={d.toISOString()} className="bg-amber-50/60 border-b border-l border-amber-100 p-1.5 space-y-1">
              {spots.length === 0 && <p className="text-[10px] text-green-600 text-center pt-1">✓ covered</p>}
              {spots.map((sp) => (
                <button
                  key={sp.key}
                  onClick={() => setAssigning(sp)}
                  className="w-full flex items-center gap-1 rounded-full pl-1.5 pr-2 py-0.5 bg-white border border-dashed border-amber-300 hover:border-amber-500 hover:bg-amber-50 transition-colors text-left"
                  title="Click to assign someone"
                >
                  <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: sp.sample.worker_type_color || FALLBACK }} />
                  <span className="text-[11px] font-semibold text-slate-700 whitespace-nowrap">{t(sp.sample.start_time)}–{t(sp.sample.end_time)}</span>
                  <span className="text-[10px] text-slate-500 truncate">{sp.sample.worker_type_name ?? sp.sample.title}</span>
                  {sp.missing > 1 && <span className="text-[10px] font-bold text-amber-600">×{sp.missing}</span>}
                  <Plus size={10} className="ml-auto shrink-0 text-amber-500" />
                </button>
              ))}
            </div>
          )
        })}
        <div className="bg-amber-50/60 border-b border-l border-amber-100" />

        {/* One row per person */}
        {staff.map((u, i) => {
          const hrs = weekHours.get(u.id) ?? 0
          const over = hrs > (u.max_hours_per_week || 40)
          const ot = hrs > 44
          const stripe = i % 2 === 1 ? 'bg-slate-50/50' : 'bg-white'
          return (
            <Fragment key={u.id}>
              <div className={`sticky left-0 z-10 ${stripe} px-4 py-2 border-b border-slate-100 flex items-center gap-2.5`}>
                <div className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                  style={{ backgroundColor: u.worker_type_colors?.[0] || u.worker_type_color || FALLBACK }}>
                  {initials(u.full_name)}
                </div>
                <div className="min-w-0">
                  <p className="font-medium text-slate-800 truncate">{u.full_name}</p>
                  <p className="text-[11px] text-slate-400 truncate">{(u.worker_type_names ?? []).join(' · ') || u.role}</p>
                </div>
              </div>
              {days.map((d) => {
                const key = `${u.id}|${toISODateString(d)}`
                const cell = byCell.get(key) ?? []
                const free = canWork(u.id, d)
                return (
                  <div key={key} className={`border-b border-l border-slate-100 p-1.5 space-y-1 ${isSameDay(d, today) ? 'bg-primary-soft' : stripe}`}>
                    {cell.map((s) => (
                      <button key={s.id} onClick={() => setMenu({ shift: s })}
                        className="w-full text-left rounded-md px-2 py-1 hover:brightness-95 transition" style={chipStyle(s.worker_type_color)}>
                        <p className="text-[12px] font-semibold text-slate-800 leading-tight">{t(s.start_time)}–{t(s.end_time)}</p>
                        <p className="text-[10px] text-slate-500 leading-tight truncate">{s.worker_type_name ?? s.title}</p>
                      </button>
                    ))}
                    {cell.length === 0 && !free && (
                      <p className="text-[10px] text-slate-300 text-center pt-2 select-none">can’t work</p>
                    )}
                  </div>
                )
              })}
              <div className={`border-b border-l border-slate-100 flex flex-col items-center justify-center ${stripe}`}>
                <span className={`text-sm font-bold ${ot ? 'text-red-600' : over ? 'text-amber-600' : hrs ? 'text-slate-700' : 'text-slate-300'}`}>
                  {hrs ? `${Math.round(hrs * 10) / 10}h` : '—'}
                </span>
                {(over || ot) && <span className="text-[9px] text-slate-400">{ot ? 'overtime' : `max ${u.max_hours_per_week}h`}</span>}
              </div>
            </Fragment>
          )
        })}

        {/* Daily totals */}
        <div className="sticky left-0 z-10 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-500">People working</div>
        {days.map((d) => {
          const dayShifts = shifts.filter((s) => s.assigned_to && s.date === toISODateString(d))
          const people = new Set(dayShifts.map((s) => s.assigned_to)).size
          const hrs = dayShifts.reduce((n, s) => n + hoursOf(s), 0)
          return (
            <div key={d.toISOString()} className="bg-slate-50 border-l border-slate-100 px-2 py-2 text-center">
              <p className="text-sm font-semibold text-slate-700">{people}</p>
              <p className="text-[10px] text-slate-400">{Math.round(hrs)}h</p>
            </div>
          )
        })}
        <div className="bg-slate-50 border-l border-slate-100" />
      </div>

      {/* Shift actions */}
      {menu && (
        <Popup onClose={() => setMenu(null)} title={`${menu.shift.assigned_worker_name} · ${format(new Date(menu.shift.date + 'T00:00:00'), 'EEE MMM d')}`}>
          <p className="text-sm text-slate-600 mb-3">
            {t(menu.shift.start_time)}–{t(menu.shift.end_time)} · {menu.shift.title} · {menu.shift.worker_type_name}
          </p>
          <div className="space-y-1.5">
            <button className="btn-secondary w-full justify-start" onClick={() => pickupMut.mutate(menu.shift.id)}><UserX size={14} /> Open for pickup</button>
            <button className="btn-secondary w-full justify-start" onClick={() => sickMut.mutate(menu.shift.id)}><Thermometer size={14} /> Sick call — find cover</button>
            <button className="btn-secondary w-full justify-start text-red-600" onClick={() => removeMut.mutate(menu.shift.id)}><Trash2 size={14} /> Remove shift</button>
          </div>
        </Popup>
      )}

      {/* Assign an open spot */}
      {assigning && (
        <Popup onClose={() => setAssigning(null)} title={`Who should work ${t(assigning.sample.start_time)}–${t(assigning.sample.end_time)}?`}>
          <p className="text-sm text-slate-500 mb-3">
            {format(new Date(assigning.sample.date + 'T00:00:00'), 'EEEE MMM d')} · {assigning.sample.worker_type_name}
          </p>
          <AssignList
            candidates={staff.filter((u) => (u.worker_type_ids ?? []).includes(assigning.sample.worker_type_id))}
            date={new Date(assigning.sample.date + 'T00:00:00')}
            canWork={canWork}
            hours={weekHours}
            busy={(uid) => (byCell.get(`${uid}|${assigning.sample.date}`) ?? []).length > 0}
            onPick={(uid) => assignMut.mutate({ shiftId: (assigning.shift ?? assigning.sample).id, userId: uid })}
          />
        </Popup>
      )}
    </div>
  )
}

function Popup({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-semibold text-slate-800">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function AssignList({ candidates, date, canWork, hours, busy, onPick }: {
  candidates: User[]
  date: Date
  canWork: (id: string, d: Date) => boolean
  hours: Map<string, number>
  busy: (id: string) => boolean
  onPick: (id: string) => void
}) {
  const ranked = [...candidates].sort((a, b) => {
    const score = (u: User) => (canWork(u.id, date) ? 0 : 2) + (busy(u.id) ? 1 : 0)
    return score(a) - score(b) || (hours.get(a.id) ?? 0) - (hours.get(b.id) ?? 0)
  })
  if (ranked.length === 0) return <p className="text-sm text-slate-500">No one on the team has this role yet.</p>
  return (
    <div className="space-y-1 max-h-72 overflow-y-auto">
      {ranked.map((u) => {
        const free = canWork(u.id, date)
        const already = busy(u.id)
        return (
          <button key={u.id} onClick={() => onPick(u.id)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 hover:border-brand-400 hover:bg-brand-50 text-left">
            <span className="font-medium text-sm text-slate-800 flex-1">{u.full_name}</span>
            <span className="text-[11px] text-slate-400">{Math.round((hours.get(u.id) ?? 0) * 10) / 10}h</span>
            {!free && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">can’t work</span>}
            {already && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700">working that day</span>}
          </button>
        )
      })}
    </div>
  )
}
