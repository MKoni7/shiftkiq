import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { getApiError, toISODateString } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import type { WorkerType } from '../../types'
import { Button, Callout, Input, Modal } from '../../ui'

const field = 'flex flex-col gap-1 text-small font-medium text-ink'
const select = 'h-control-md w-full rounded-md border border-border-strong bg-surface px-3 text-body text-ink'

/** A one-off shift outside the templates (an event, a delivery). It shows in the calendar in the block it starts in. */
export default function AddShiftDialog({ open, weekStart, workerTypes, onClose, onAdded }: {
  open: boolean
  weekStart: Date
  workerTypes: WorkerType[]
  onClose: () => void
  onAdded: () => void
}) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d })
  const [date, setDate] = useState(toISODateString(days[0]))
  const [title, setTitle] = useState('')
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('17:00')
  const [role, setRole] = useState('')
  const [count, setCount] = useState(1)
  const [error, setError] = useState<string | null>(null)

  const add = useMutation({
    mutationFn: () => shiftsApi.create({
      title: title.trim() || 'Extra shift', date, start_time: start, end_time: end,
      worker_type_id: role || workerTypes[0]?.id, required_count: count,
    } as Parameters<typeof shiftsApi.create>[0]),
    onSuccess: () => { onAdded(); showToast('Shift added'); setError(null); onClose() },
    onError: (e) => setError(getApiError(e, "Couldn't add the shift")),
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a shift by hand"
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button icon={Plus} loading={add.isPending} disabled={!workerTypes.length} onClick={() => add.mutate()}>Add shift</Button>
      </>}
    >
      <div className="grid grid-cols-2 gap-3">
        <label className={`${field} col-span-2`}>Name<Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Catering prep" /></label>
        <label className={field}>Day
          <select className={select} value={date} onChange={(e) => setDate(e.target.value)}>
            {days.map((d) => <option key={d.toISOString()} value={toISODateString(d)}>{d.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })}</option>)}
          </select>
        </label>
        <label className={field}>Role
          <select className={select} value={role || workerTypes[0]?.id || ''} onChange={(e) => setRole(e.target.value)}>
            {workerTypes.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
        <label className={field}>Starts<Input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label className={field}>Ends<Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        <label className={field}>People needed<Input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Number(e.target.value)))} /></label>
      </div>
      {!workerTypes.length && <Callout tone="info" title="Add a job role first" className="mt-3">Shifts need a role (Grill, Cashier…). Add one in Job roles.</Callout>}
      {error && <Callout tone="danger" title="Nothing was added" className="mt-3">{error}</Callout>}
    </Modal>
  )
}
