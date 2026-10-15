import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Thermometer, Trash2, UserX } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { managerApi } from '../../api/manager'
import { availabilityApi } from '../../api/availability'
import { getApiError } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import type { SpotRef } from '../../lib/calendar'
import type { Shift, User } from '../../types'
import { Badge, Button, Callout, Modal, PersonChip, formatRange, parseTime } from '../../ui'

interface OrgAvailability {
  availability: Array<{ worker_id: string; day_of_week: number }>
  workers_without_availability: Array<{ id: string }>
}

/** Whether someone has availability on a date (true when they have nothing on file, so they aren't greyed out). */
export function useCanWork(weekStart: string) {
  const { data } = useQuery({
    queryKey: ['org-availability', weekStart],
    queryFn: () => availabilityApi.getOrgAvailability(weekStart) as Promise<OrgAvailability>,
  })
  return useMemo(() => {
    const days = new Set<string>()
    const unknown = new Set((data?.workers_without_availability ?? []).map((w) => w.id))
    for (const a of data?.availability ?? []) days.add(`${a.worker_id}|${a.day_of_week}`)
    return (userId: string, date: string) => {
      if (!data || unknown.has(userId)) return true
      const dow = (new Date(`${date}T12:00:00`).getDay() + 6) % 7
      return days.has(`${userId}|${dow}`)
    }
  }, [data])
}

function hoursOf(s: Shift) {
  const start = parseTime(s.start_time)
  let end = parseTime(s.end_time, true)
  if (end <= start) end += 24
  return end - start
}

/** People who could fill a spot, best first: available, not already working that day, fewest hours. */
export function AssignList({ candidates, date, canWork, hours, busy, onPick, picking }: {
  candidates: User[]
  date: string
  canWork: (id: string, date: string) => boolean
  hours: Map<string, number>
  busy: (id: string) => boolean
  onPick: (id: string) => void
  picking?: string | null
}) {
  const ranked = [...candidates].sort((a, b) => {
    const score = (u: User) => (canWork(u.id, date) ? 0 : 2) + (busy(u.id) ? 1 : 0)
    return score(a) - score(b) || (hours.get(a.id) ?? 0) - (hours.get(b.id) ?? 0)
  })
  if (ranked.length === 0) return <p className="m-0 text-body text-ink-muted">No one on the team has this role yet.</p>
  return (
    <ul className="m-0 flex max-h-72 list-none flex-col gap-1 overflow-y-auto p-0">
      {ranked.map((u) => (
        <li key={u.id}>
          <button
            type="button"
            onClick={() => onPick(u.id)}
            disabled={!!picking}
            className="flex w-full items-center gap-2 rounded-md border border-border px-3 py-2 text-left hover:border-primary hover:bg-primary-soft disabled:opacity-60"
          >
            <span className="flex-1 text-body font-medium text-ink">{u.full_name}</span>
            <span className="tabular text-caption font-normal text-ink-subtle">{Math.round((hours.get(u.id) ?? 0) * 10) / 10} h</span>
            {!canWork(u.id, date) && <Badge>Not available</Badge>}
            {busy(u.id) && <Badge tone="warning">Working that day</Badge>}
            {picking === u.id && <span className="text-caption text-primary">Assigning…</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}

/**
 * Click a person or open spot in the calendar: assign someone to an open spot (rules checked by the server),
 * or act on an assigned shift (sick call, open for pickup, delete).
 */
export default function SpotDialog({ spot, shifts, users, weekStart, onClose }: {
  spot: SpotRef | null
  shifts: Shift[]
  users: User[]
  weekStart: string
  onClose: () => void
}) {
  const qc = useQueryClient()
  const canWork = useCanWork(weekStart)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const done = (message: string) => {
    qc.invalidateQueries({ queryKey: ['shifts'] })
    qc.invalidateQueries({ queryKey: ['open-reasons'] })
    qc.invalidateQueries({ queryKey: ['compliance'] })
    qc.invalidateQueries({ queryKey: ['manager-decisions'] })
    showToast(message)
    setError(null)
    setConfirmDelete(false)
    onClose()
  }
  const fail = (e: unknown) => setError(getApiError(e, "That didn't work. Refresh and try again."))

  const assign = useMutation({
    mutationFn: (userId: string) => managerApi.offerShift(spot!.shiftId, userId),
    onSuccess: (_, userId) => done(`${users.find((u) => u.id === userId)?.full_name ?? 'They'} is on the ${spot?.shift.worker_type_name ?? 'shift'}`),
    onError: fail,
  })
  const sick = useMutation({ mutationFn: () => shiftsApi.sickCall(spot!.shiftId), onSuccess: () => done('Called out. Eligible staff were told'), onError: fail })
  const release = useMutation({ mutationFn: () => shiftsApi.openForPickup(spot!.shiftId), onSuccess: () => done('Shift opened for pickup'), onError: fail })
  const remove = useMutation({ mutationFn: () => shiftsApi.remove(spot!.shiftId), onSuccess: () => done('Shift deleted'), onError: fail })

  if (!spot) return null
  const s = spot.shift
  const range = formatRange(parseTime(s.start_time), parseTime(s.end_time, true), true)
  const when = new Date(`${s.date}T12:00:00`).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' })
  const role = s.worker_type_name ?? s.title
  const person = spot.userId ? users.find((u) => u.id === spot.userId) : undefined
  const isOpen = spot.kind === 'open' || spot.kind === 'extra' || (spot.kind === 'callout' && !s.assigned_to)

  const hours = new Map<string, number>()
  for (const x of shifts) if (x.assigned_to) hours.set(x.assigned_to, (hours.get(x.assigned_to) ?? 0) + hoursOf(x))
  const candidates = users.filter((u) => u.is_active && (u.worker_type_ids ?? []).includes(s.worker_type_id))
  const busy = (uid: string) => shifts.some((x) => x.date === s.date && x.assigned_to === uid)
  const close = () => { setError(null); setConfirmDelete(false); onClose() }

  return (
    <Modal
      open
      onClose={close}
      title={isOpen ? `Who should work ${role}?` : `${person?.full_name ?? s.assigned_worker_name ?? 'Shift'}`}
      footer={!isOpen ? (
        confirmDelete ? (
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Keep shift</Button>
            <Button variant="danger" icon={Trash2} loading={remove.isPending} onClick={() => remove.mutate()}>Delete shift</Button>
          </>
        ) : (
          <Button variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)}>Delete shift</Button>
        )
      ) : undefined}
    >
      <div className="flex flex-col gap-4">
        <p className="m-0 text-body text-ink-muted">{when} · {role} · {range}</p>
        {spot.kind === 'callout' && s.call_out_reason && (
          <Callout tone="danger" title="Called out">
            {users.find((u) => u.id === s.original_worker_id)?.full_name ?? 'Someone'} called out ({s.call_out_reason}).
            {s.assigned_to ? ` ${s.assigned_worker_name} is covering.` : ' Pick someone to cover it.'}
          </Callout>
        )}
        {confirmDelete && <Callout tone="danger" title="Delete this shift?">It's removed from the schedule for everyone. Use Open for pickup if you only want someone else to take it.</Callout>}
        {isOpen ? (
          <AssignList
            candidates={candidates}
            date={s.date}
            canWork={canWork}
            hours={hours}
            busy={busy}
            picking={assign.isPending ? assign.variables : null}
            onPick={(id) => assign.mutate(id)}
          />
        ) : (
          <>
            {person && <PersonChip name={person.full_name} meta={`${role} · ${Math.round((hours.get(person.id) ?? 0) * 10) / 10} h this week`} roleColor={s.worker_type_color} size="lg" />}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={Thermometer} loading={sick.isPending} onClick={() => sick.mutate()}>Called out sick</Button>
              <Button variant="secondary" icon={UserX} loading={release.isPending} onClick={() => release.mutate()}>Open for pickup</Button>
            </div>
          </>
        )}
        {error && <Callout tone="danger" title="Nothing was changed">{error}</Callout>}
      </div>
    </Modal>
  )
}
