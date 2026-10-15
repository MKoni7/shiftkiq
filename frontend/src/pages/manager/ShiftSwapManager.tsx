import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { CheckCircle, XCircle, CheckCheck } from 'lucide-react'
import { swapApi } from '../../api/swap'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { StatusBadge } from '../../ui'
import { showErrorToast, showToast } from '../../lib/toast'

export default function ShiftSwapManager() {
  const qc = useQueryClient()
  const [bulkLoading, setBulkLoading] = useState(false)

  const { data: swaps = [], isLoading } = useQuery({
    queryKey: ['swaps', 'all'],
    queryFn: swapApi.allSwaps,
  })

  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      swapApi.reviewSwap(id, { status }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['swaps'] }); showToast('Swap reviewed') },
    onError: () => showErrorToast('Failed'),
  })

  const approveAll = async () => {
    const pending = swaps.filter((s) => s.status === 'pending')
    if (pending.length === 0) return
    setBulkLoading(true)
    try {
      for (const req of pending) {
        await swapApi.reviewSwap(req.id, { status: 'approved' })
      }
      qc.invalidateQueries({ queryKey: ['swaps'] })
      showToast(`Approved all ${pending.length} request${pending.length !== 1 ? 's' : ''}`)
    } catch { showErrorToast('Some approvals failed') }
    setBulkLoading(false)
  }

  if (isLoading) return <PageLoader />

  const pending = swaps.filter((s) => s.status === 'pending' || s.status === 'pending_approval')
  const history = swaps.filter((s) => s.status !== 'pending' && s.status !== 'pending_approval')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="min-w-0">
          <h2 className="section-title">Pending Swap Requests ({pending.length})</h2>
          <p className="text-sm text-slate-500 mt-1">Workers requesting to give away or swap shifts.</p>
        </div>
        {pending.length > 1 && (
          <button
            onClick={approveAll}
            disabled={bulkLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-green-700 bg-green-50 hover:bg-green-100 rounded-lg border border-green-200 font-medium transition-colors"
          >
            <CheckCheck size={14} /> {bulkLoading ? 'Approving…' : 'Approve All'}
          </button>
        )}
      </div>

      <div className="space-y-3">
        {pending.length === 0 && (
          <div className="card p-8 text-center">
            <CheckCircle size={32} className="text-green-400 mx-auto mb-2" />
            <p className="text-slate-500 text-sm">No pending requests</p>
          </div>
        )}
        {pending.map((req) => (
          <div key={req.id} className="card p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
              <div className="flex-1">
                <p className="font-semibold text-slate-900">{req.requester_name}</p>
                <p className="text-sm text-slate-600 mt-0.5">
                  Wants to give away: <span className="font-medium">{req.shift_title}</span>{' '}
                  on <span className="font-medium">{req.shift_date ? format(new Date(req.shift_date + 'T00:00:00'), 'EEE, MMM d') : '—'}</span>
                </p>
                {req.target_worker_name ? (
                  <p className="text-sm text-slate-500 mt-0.5">Swap with: <strong>{req.target_worker_name}</strong></p>
                ) : req.responder_name ? (
                  <p className="text-sm text-blue-600 mt-0.5">
                    <strong>{req.responder_name}</strong> wants to pick up this shift
                  </p>
                ) : (
                  <p className="text-sm text-amber-600 mt-0.5">Open for anyone to take</p>
                )}
                {req.reason && <p className="text-sm text-slate-400 mt-1 italic">"{req.reason}"</p>}
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => reviewMut.mutate({ id: req.id, status: 'approved' })}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-green-700 bg-green-50 hover:bg-green-100 rounded-lg border border-green-200 font-medium"
                >
                  <CheckCircle size={14} /> Approve
                </button>
                <button
                  onClick={() => reviewMut.mutate({ id: req.id, status: 'denied' })}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 font-medium"
                >
                  <XCircle size={14} /> Deny
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {history.length > 0 && (
        <div>
          <h2 className="section-title mb-3">History</h2>
          {/* Desktop table */}
          <div className="card overflow-hidden hidden sm:block">
            <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Requester</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Shift</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">{r.requester_name}</td>
                    <td className="px-4 py-3 text-slate-600">{r.shift_title} — {r.shift_date}</td>
                    <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
          {/* Mobile cards */}
          <div className="sm:hidden space-y-2">
            {history.map((r) => (
              <div key={r.id} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-slate-800 text-sm">{r.requester_name}</p>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-sm text-slate-500 mt-1">{r.shift_title}</p>
                {r.shift_date && <p className="text-xs text-slate-400 mt-0.5">{r.shift_date}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
