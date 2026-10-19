import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { managerApi } from '../../api/manager'
import { getApiError, toISODateString } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import type { Shift, ShiftTemplate, User, WorkerType } from '../../types'
import { Button, Callout, Modal, formatRange, parseTime } from '../../ui'

const field = 'flex flex-col gap-1 text-small font-medium text-ink'
const select = 'h-control-md w-full rounded-md border border-border-strong bg-surface px-3 text-body text-ink'

export interface AddPersonShiftTarget {
  user: User
  date: Date
  /** 0 = Monday. */
  dayIndex: number
}

/**
 * "Add shift for {name} on {day}" from a blank cell in Schedule · By person. Fills a matching open spot if there is one,
 * otherwise adds the shift; either way the person goes through the same rule check as offering an open spot, and nothing
 * is kept if they can't take it.
 */
export default function AddPersonShiftDialog({ target, shifts, templates, workerTypes, onClose, onAdded }: {
  target: AddPersonShiftTarget | null
  shifts: Shift[]
  templates: ShiftTemplate[]
  workerTypes: WorkerType[]
  onClose: () => void
  onAdded: () => void
}) {
  const dayTemplates = templates.filter((t) => t.day_of_week === target?.dayIndex).sort((a, b) => a.start_time.localeCompare(b.start_time))
  const trained = workerTypes.filter((w) => target?.user.worker_type_ids?.includes(w.id))
  const roles = trained.length ? trained : workerTypes
  const [templateId, setTemplateId] = useState('')
  const [role, setRole] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setTemplateId(dayTemplates[0]?.id ?? '')
    setRole(roles[0]?.id ?? '')
    setError(null)
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps

  const add = useMutation({
    mutationFn: async () => {
      const t = dayTemplates.find((x) => x.id === templateId)
      if (!target || !t || !role) throw new Error('Pick a shift and a role.')
      const date = toISODateString(target.date)
      const open = shifts.find((s) => s.date === date && s.template_id === t.id && s.worker_type_id === role && !s.assigned_to && s.status !== 'cancelled')
      if (open) return managerApi.offerShift(open.id, target.user.id)
      const made = await shiftsApi.create({
        title: t.name, template_id: t.id, date, start_time: t.start_time, end_time: t.end_time, worker_type_id: role, required_count: 1,
      } as Parameters<typeof shiftsApi.create>[0])
      try {
        return await managerApi.offerShift(made.id, target.user.id)
      } catch (e) {
        await shiftsApi.remove(made.id).catch(() => undefined)
        throw e
      }
    },
    onSuccess: () => { onAdded(); showToast(`Shift added for ${target?.user.first_name}`); onClose() },
    onError: (e) => setError(getApiError(e, "Couldn't add the shift")),
  })

  const day = target?.date.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })
  return (
    <Modal
      open={!!target}
      onClose={onClose}
      title={`Add shift for ${target?.user.full_name ?? ''} on ${day ?? ''}`}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button icon={Plus} loading={add.isPending} disabled={!dayTemplates.length || !roles.length} onClick={() => add.mutate()}>Add shift</Button>
      </>}
    >
      {dayTemplates.length ? (
        <div className="grid grid-cols-2 gap-3">
          <label className={field}>Shift
            <select className={select} value={templateId} onChange={(e) => { setTemplateId(e.target.value); setError(null) }}>
              {dayTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} · {formatRange(parseTime(t.start_time), parseTime(t.end_time, true))}</option>)}
            </select>
          </label>
          <label className={field}>Role
            <select className={select} value={role} onChange={(e) => { setRole(e.target.value); setError(null) }}>
              {roles.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          <p className="col-span-2 m-0 text-small text-ink-muted">Rules are checked before it's saved: availability, time off, rest between shifts and weekly hours.</p>
        </div>
      ) : (
        <Callout tone="info" title="No shift templates on this day">Add one in Shift templates, or use More › Add a shift by hand.</Callout>
      )}
      {error && <Callout tone="danger" title="Nothing was added" className="mt-3">{error}</Callout>}
    </Modal>
  )
}
