import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Zap, Hand } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { swapApi } from '../../api/swap'
import { getApiError } from '../../lib/utils'
import { formatTime } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { Modal } from '../../ui'
import { showErrorToast, showToast } from '../../lib/toast'

export default function OpenShifts() {
  const qc = useQueryClient()
  const [bidShift, setBidShift] = useState<string | null>(null)
  const [bidMessage, setBidMessage] = useState('')

  const { data: openShifts = [], isLoading } = useQuery({
    queryKey: ['shifts-open'],
    queryFn: shiftsApi.listOpen,
  })

  const claimMutation = useMutation({
    mutationFn: (id: string) => shiftsApi.claim(id),
    onSuccess: () => { showToast('Shift claimed!'); qc.invalidateQueries({ queryKey: ['shifts-open'] }) },
    onError: (err: unknown) => showErrorToast(getApiError(err, 'Could not claim shift')),
  })

  const bidMutation = useMutation({
    mutationFn: ({ shiftId, message }: { shiftId: string; message: string }) =>
      swapApi.placeBid({ shift_id: shiftId, message }),
    onSuccess: (r) => {
      showToast(r.outcome === 'approved' ? 'It’s yours — the shift is on your schedule' : 'Sent to your manager for a quick OK')
      qc.invalidateQueries({ queryKey: ['shifts-open'] })
      setBidShift(null)
      setBidMessage('')
    },
    onError: (err: unknown) => showErrorToast(getApiError(err, 'Could not place bid')),
  })

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        These shifts are available for pickup — either because a worker called in sick or rescheduled.
      </p>

      {openShifts.length === 0 ? (
        <div className="card p-12 text-center text-slate-400">
          <Zap size={32} className="mx-auto mb-3 opacity-40" />
          <p className="font-medium">No open shifts right now</p>
          <p className="text-sm mt-1">Check back later — shifts open up when workers reschedule.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {openShifts.map((shift) => (
            <div key={shift.id} className="card p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold text-slate-800">
                    {format(new Date(shift.date + 'T00:00:00'), 'EEEE, MMM d')}
                  </p>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                    &nbsp;•&nbsp; {shift.duration_hours}h
                  </p>
                </div>
                {shift.worker_type_name && (
                  <span className="badge bg-indigo-100 text-indigo-700 text-xs">{shift.worker_type_name}</span>
                )}
              </div>

              {shift.handover_notes && (
                <p className="text-xs bg-amber-50 border border-amber-100 rounded p-2 text-amber-800 italic">
                  "{shift.handover_notes}"
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  className="btn-primary flex-1 flex items-center justify-center gap-1.5 text-sm"
                  onClick={() => claimMutation.mutate(shift.id)}
                  disabled={claimMutation.isPending}
                >
                  <Zap size={14} /> Claim Now
                </button>
                <button
                  className="btn-secondary flex items-center gap-1.5 text-sm"
                  onClick={() => { setBidShift(shift.id); setBidMessage('') }}
                >
                  <Hand size={14} /> Bid
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bid modal */}
      <Modal open={!!bidShift} onClose={() => setBidShift(null)} title="Place a Bid">
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Bidding lets you express interest. The manager will choose among all bids.
          </p>
          <div>
            <label className="label">Message (optional)</label>
            <textarea
              className="input w-full h-24 resize-none"
              placeholder="Why would you like this shift? Any relevant notes..."
              value={bidMessage}
              onChange={(e) => setBidMessage(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setBidShift(null)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={bidMutation.isPending}
              onClick={() => bidShift && bidMutation.mutate({ shiftId: bidShift, message: bidMessage })}
            >
              {bidMutation.isPending ? 'Placing...' : 'Place Bid'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
