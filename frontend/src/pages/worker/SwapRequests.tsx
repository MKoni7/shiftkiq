import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { PlusCircle, ArrowLeftRight } from 'lucide-react'
import { swapApi } from '../../api/swap'
import { shiftsApi } from '../../api/shifts'
import { useAuthStore } from '../../store/authStore'
import { getMondayOfWeek, toISODateString, formatTime, getApiError } from '../../lib/utils'
import { addDays } from 'date-fns'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import { PageLoader } from '../../components/common/LoadingSpinner'
import toast from 'react-hot-toast'

export default function SwapRequests() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [selectedShiftId, setSelectedShiftId] = useState('')
  const [reason, setReason] = useState('')

  const weekStart = getMondayOfWeek(new Date())
  const weekEnd = addDays(weekStart, 6)

  const { data: mySwaps = [], isLoading } = useQuery({
    queryKey: ['my-swaps'],
    queryFn: swapApi.mySwaps,
  })

  const { data: myShifts = [] } = useQuery({
    queryKey: ['shifts', toISODateString(weekStart)],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(weekStart), week_end: toISODateString(weekEnd) }),
    select: (data: any[]) => data.filter((s: any) => s.assigned_to === user?.id && s.status === 'assigned'),
  })

  const requestMutation = useMutation({
    mutationFn: () => swapApi.requestSwap({ shift_id: selectedShiftId, reason }),
    onSuccess: () => {
      toast.success('Swap request submitted')
      qc.invalidateQueries({ queryKey: ['my-swaps'] })
      setShowForm(false)
      setSelectedShiftId('')
      setReason('')
    },
    onError: (err: unknown) => toast.error(getApiError(err, 'Could not submit request')),
  })

  if (isLoading) return <PageLoader />

  const pending = mySwaps.filter((r: any) => r.status === 'pending' || r.status === 'pending_approval')
  const reviewed = mySwaps.filter((r: any) => r.status !== 'pending' && r.status !== 'pending_approval')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-slate-500">
          Request to swap or release one of your assigned shifts.
        </p>
        <button className="btn-primary flex items-center gap-2" onClick={() => setShowForm(true)}>
          <PlusCircle size={16} /> New Swap Request
        </button>
      </div>

      {/* Pending */}
      {pending.length > 0 && (
        <div className="card p-5">
          <h3 className="section-title mb-4">Pending Requests</h3>
          <div className="space-y-3">
            {pending.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between p-3 bg-amber-50 border border-amber-100 rounded-lg">
                <div className="flex items-center gap-3">
                  <ArrowLeftRight size={16} className="text-amber-500" />
                  <div>
                    <p className="font-medium text-slate-800 text-sm">
                      {r.shift_date ? format(new Date(r.shift_date + 'T00:00:00'), 'EEE, MMM d') : 'Shift swap'}
                    </p>
                    {r.reason && <p className="text-xs text-slate-500 mt-0.5">{r.reason}</p>}
                  </div>
                </div>
                <Badge status={r.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History */}
      <div className="card p-4 sm:p-5">
        <h3 className="section-title mb-4">Request History</h3>
        {reviewed.length === 0 && pending.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-6">No swap requests yet</p>
        ) : reviewed.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-4">No reviewed requests yet</p>
        ) : (
          <>
          {/* Desktop table */}
          <div className="overflow-x-auto hidden sm:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-100">
                <th className="pb-2 font-medium">Shift Date</th>
                <th className="pb-2 font-medium">Reason</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Reviewed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {reviewed.map((r: any) => (
                <tr key={r.id} className="text-slate-600">
                  <td className="py-3">
                    {r.shift_date ? format(new Date(r.shift_date + 'T00:00:00'), 'EEE, MMM d, yyyy') : '—'}
                  </td>
                  <td className="py-3">{r.reason || <span className="italic text-slate-400">—</span>}</td>
                  <td className="py-3"><Badge status={r.status} /></td>
                  <td className="py-3 text-slate-400">
                    {r.reviewed_at ? format(new Date(r.reviewed_at), 'MMM d') : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {/* Mobile cards */}
          <div className="sm:hidden space-y-2">
            {reviewed.map((r: any) => (
              <div key={r.id} className="p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-slate-800 text-sm">
                    {r.shift_date ? format(new Date(r.shift_date + 'T00:00:00'), 'EEE, MMM d') : 'Shift swap'}
                  </p>
                  <Badge status={r.status} />
                </div>
                {r.reason && <p className="text-sm text-slate-500 mt-1">{r.reason}</p>}
                {r.reviewed_at && (
                  <p className="text-xs text-slate-400 mt-1">Reviewed {format(new Date(r.reviewed_at), 'MMM d')}</p>
                )}
              </div>
            ))}
          </div>
          </>
        )}
      </div>

      {/* New request modal */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="New Swap Request">
        <div className="space-y-4">
          <p className="text-sm text-slate-500">
            Select one of your upcoming shifts to request a swap or release.
          </p>
          <div>
            <label className="label">Shift</label>
            {myShifts.length === 0 ? (
              <p className="text-sm text-slate-400 italic">No assigned shifts this week</p>
            ) : (
              <select
                className="input w-full"
                value={selectedShiftId}
                onChange={(e) => setSelectedShiftId(e.target.value)}
              >
                <option value="">— Select a shift —</option>
                {myShifts.map((s: any) => (
                  <option key={s.id} value={s.id}>
                    {format(new Date(s.date + 'T00:00:00'), 'EEE, MMM d')} — {formatTime(s.start_time)} – {formatTime(s.end_time)}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div>
            <label className="label">Reason (optional)</label>
            <textarea
              className="input w-full h-20 resize-none"
              placeholder="Why do you need to swap this shift?"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!selectedShiftId || requestMutation.isPending}
              onClick={() => requestMutation.mutate()}
            >
              {requestMutation.isPending ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
