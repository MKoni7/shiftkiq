import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarOff, Clock } from 'lucide-react'
import { holidaysApi, type Holiday } from '../../api/holidays'
import { shiftsApi } from '../../api/shifts'
import { getApiError } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import type { Shift } from '../../types'
import { Button, Callout, Input, Modal } from '../../ui'

/** How to run a holiday: closed (removes that day's shifts, after a confirm) or custom hours. */
export default function HolidayDialog({ holiday, shifts, onClose }: { holiday: Holiday | null; shifts: Shift[]; onClose: () => void }) {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'choose' | 'custom' | 'confirm-close'>('choose')
  const [open, setOpen] = useState(holiday?.custom_open_time ?? '10:00')
  const [close, setClose] = useState(holiday?.custom_close_time ?? '16:00')
  const [error, setError] = useState<string | null>(null)
  const dayShifts = holiday ? shifts.filter((s) => s.date === holiday.date) : []

  const finish = (message: string) => {
    qc.invalidateQueries({ queryKey: ['shifts'] })
    qc.invalidateQueries({ queryKey: ['holidays-check'] })
    showToast(message)
    setMode('choose')
    onClose()
  }
  const markClosed = useMutation({
    mutationFn: async () => {
      await holidaysApi.update(holiday!.id, { is_closed: true, custom_open_time: null, custom_close_time: null })
      for (const s of dayShifts) await shiftsApi.remove(s.id)
    },
    onSuccess: () => finish(`${holiday!.name}: closed`),
    onError: (e) => setError(getApiError(e, "Couldn't mark it closed")),
  })
  const customHours = useMutation({
    mutationFn: () => holidaysApi.update(holiday!.id, { is_closed: false, custom_open_time: open, custom_close_time: close }),
    onSuccess: () => finish(`${holiday!.name}: open ${open} – ${close}`),
    onError: (e) => setError(getApiError(e, "Couldn't save the hours")),
  })

  if (!holiday) return null
  const when = new Date(`${holiday.date}T12:00:00`).toLocaleDateString('en-CA', { weekday: 'long', month: 'short', day: 'numeric' })
  const dismiss = () => { setMode('choose'); setError(null); onClose() }

  return (
    <Modal
      open
      onClose={dismiss}
      title={mode === 'confirm-close' ? `Close on ${holiday.name}?` : `${holiday.name}, ${when}`}
      footer={
        mode === 'confirm-close' ? (
          <>
            <Button variant="secondary" onClick={() => setMode('choose')}>Keep shifts</Button>
            <Button variant="danger" icon={CalendarOff} loading={markClosed.isPending} onClick={() => markClosed.mutate()}>
              Close and delete {dayShifts.length} shift{dayShifts.length === 1 ? '' : 's'}
            </Button>
          </>
        ) : mode === 'custom' ? (
          <>
            <Button variant="secondary" onClick={() => setMode('choose')}>Back</Button>
            <Button loading={customHours.isPending} onClick={() => customHours.mutate()}>Save hours</Button>
          </>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-3">
        {mode === 'choose' && (
          <>
            <p className="m-0">How should this day be scheduled?</p>
            <button type="button" onClick={() => setMode('confirm-close')} className="flex items-center gap-3 rounded-lg border border-border p-4 text-left hover:border-danger hover:bg-danger-soft">
              <CalendarOff size={20} className="shrink-0 text-danger" aria-hidden />
              <span><span className="block font-semibold text-ink">Closed</span><span className="text-small">No shifts that day. The {dayShifts.length} already there are deleted.</span></span>
            </button>
            <button type="button" onClick={() => setMode('custom')} className="flex items-center gap-3 rounded-lg border border-border p-4 text-left hover:border-primary hover:bg-primary-soft">
              <Clock size={20} className="shrink-0 text-primary" aria-hidden />
              <span><span className="block font-semibold text-ink">Shorter hours</span><span className="text-small">Set the hours you're open that day.</span></span>
            </button>
            <p className="m-0 text-small text-ink-subtle">Running a normal day? Just close this.</p>
          </>
        )}
        {mode === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-small font-medium text-ink">Opens<Input type="time" value={open} onChange={(e) => setOpen(e.target.value)} /></label>
            <label className="flex flex-col gap-1 text-small font-medium text-ink">Closes<Input type="time" value={close} onChange={(e) => setClose(e.target.value)} /></label>
          </div>
        )}
        {mode === 'confirm-close' && <p className="m-0">The {dayShifts.length} shift{dayShifts.length === 1 ? '' : 's'} on {when} are removed for everyone. This can't be undone.</p>}
        {error && <Callout tone="danger" title="Nothing was changed">{error}</Callout>}
      </div>
    </Modal>
  )
}
