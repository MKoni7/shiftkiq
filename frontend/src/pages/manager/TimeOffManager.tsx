import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { CheckCircle, XCircle, Clock, CheckCheck } from 'lucide-react'
import { timeOffApi } from '../../api/timeOff'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { StatusBadge } from '../../ui'
import { showErrorToast, showToast } from '../../lib/toast'

export default function TimeOffManager() {
  const qc = useQueryClient()
  const [bulkLoading, setBulkLoading] = useState(false)

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['time-off', 'all'],
    queryFn: () => timeOffApi.listAll(),
  })

  const reviewMut = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes?: string }) =>
      timeOffApi.review(id, { status, manager_notes: notes }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['time-off'] }); showToast('Request reviewed') },
    onError: () => showErrorToast('Failed to review'),
  })

  const approveAll = async () => {
    const pending = requests.filter((r) => r.status === 'pending')
    if (pending.length === 0) return
    setBulkLoading(true)
    try {
      for (const req of pending) {
        await timeOffApi.review(req.id, { status: 'approved' })
      }
      qc.invalidateQueries({ queryKey: ['time-off'] })
      showToast(`Approved all ${pending.length} request${pending.length !== 1 ? 's' : ''}`)
    } catch { showErrorToast('Some approvals failed') }
    setBulkLoading(false)
  }

  if (isLoading) return <PageLoader />

  const pending = requests.filter((r) => r.status === 'pending')
  const reviewed = requests.filter((r) => r.status !== 'pending')

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="section-title">Pending Requests ({pending.length})</h2>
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
            <p className="text-slate-500 text-sm">No pending requests — you're all caught up!</p>
          </div>
        )}
        {pending.map((req) => (
          <div key={req.id} className="card p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-900">{req.worker_name}</p>
                  <StatusBadge status={req.status} />
                </div>
                <p className="text-sm text-slate-600 mt-1">
                  <span className="font-medium">{format(new Date(req.start_date), 'MMM d')}</span>
                  {' – '}
                  <span className="font-medium">{format(new Date(req.end_date), 'MMM d, yyyy')}</span>
                </p>
                {req.reason && <p className="text-sm text-slate-500 mt-1">"{req.reason}"</p>}
                <p className="text-xs text-slate-400 mt-1">Requested {format(new Date(req.created_at), 'MMM d, h:mm a')}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={() => reviewMut.mutate({ id: req.id, status: 'approved' })}
                  disabled={reviewMut.isPending}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-green-700 bg-green-50 hover:bg-green-100 rounded-lg border border-green-200 transition-colors font-medium"
                >
                  <CheckCircle size={14} /> Approve
                </button>
                <button
                  onClick={() => reviewMut.mutate({ id: req.id, status: 'denied' })}
                  disabled={reviewMut.isPending}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-700 bg-red-50 hover:bg-red-100 rounded-lg border border-red-200 transition-colors font-medium"
                >
                  <XCircle size={14} /> Deny
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {reviewed.length > 0 && (
        <div>
          <h2 className="section-title mb-3">History</h2>
          {/* Desktop table */}
          <div className="card overflow-hidden hidden sm:block">
            <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Worker</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Dates</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 uppercase">Reviewed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reviewed.map((req) => (
                  <tr key={req.id}>
                    <td className="px-4 py-3 text-sm text-slate-800">{req.worker_name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {format(new Date(req.start_date), 'MMM d')} – {format(new Date(req.end_date), 'MMM d')}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={req.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {req.reviewed_at ? format(new Date(req.reviewed_at), 'MMM d') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
          {/* Mobile cards */}
          <div className="sm:hidden space-y-2">
            {reviewed.map((req) => (
              <div key={req.id} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-slate-800 text-sm">{req.worker_name}</p>
                  <StatusBadge status={req.status} />
                </div>
                <p className="text-sm text-slate-500 mt-1">
                  {format(new Date(req.start_date), 'MMM d')} – {format(new Date(req.end_date), 'MMM d')}
                </p>
                {req.reviewed_at && (
                  <p className="text-xs text-slate-400 mt-1">Reviewed {format(new Date(req.reviewed_at), 'MMM d')}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
