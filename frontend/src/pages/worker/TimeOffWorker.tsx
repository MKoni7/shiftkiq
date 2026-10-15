import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { PlusCircle } from 'lucide-react'
import { timeOffApi } from '../../api/timeOff'
import { getApiError } from '../../lib/utils'
import Modal from '../../components/common/Modal'
import { PageLoader } from '../../components/common/LoadingSpinner'
import toast from 'react-hot-toast'
import { StatusBadge } from '../../ui'

export default function TimeOffWorker() {
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ start_date: '', end_date: '', reason: '' })

  const { data: requests = [], isLoading } = useQuery({
    queryKey: ['time-off-my'],
    queryFn: timeOffApi.listMy,
  })

  const createMutation = useMutation({
    mutationFn: () => timeOffApi.create({ start_date: form.start_date, end_date: form.end_date, reason: form.reason }),
    onSuccess: () => {
      toast.success('Request submitted')
      qc.invalidateQueries({ queryKey: ['time-off-my'] })
      setShowForm(false)
      setForm({ start_date: '', end_date: '', reason: '' })
    },
    onError: (err: unknown) => toast.error(getApiError(err, 'Could not submit request')),
  })

  if (isLoading) return <PageLoader />

  const pending = requests.filter((r) => r.status === 'pending')
  const reviewed = requests.filter((r) => r.status !== 'pending')

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button className="btn-primary flex items-center gap-2" onClick={() => setShowForm(true)}>
          <PlusCircle size={16} /> Request Time Off
        </button>
      </div>

      {/* Pending */}
      {pending.length > 0 && (
        <div className="card p-5">
          <h3 className="section-title mb-4">Pending Requests</h3>
          <div className="space-y-3">
            {pending.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 bg-amber-50 border border-amber-100 rounded-lg">
                <div>
                  <p className="font-medium text-slate-800">
                    {format(new Date(r.start_date + 'T00:00:00'), 'MMM d')} – {format(new Date(r.end_date + 'T00:00:00'), 'MMM d, yyyy')}
                  </p>
                  {r.reason && <p className="text-sm text-slate-500 mt-0.5">{r.reason}</p>}
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History */}
      <div className="card p-4 sm:p-5">
        <h3 className="section-title mb-4">Request History</h3>
        {reviewed.length === 0 && pending.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-6">No time off requests yet</p>
        ) : reviewed.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-4">No reviewed requests yet</p>
        ) : (
          <>
          {/* Desktop table */}
          <div className="overflow-x-auto hidden sm:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500 border-b border-slate-100">
                <th className="pb-2 font-medium">Dates</th>
                <th className="pb-2 font-medium">Reason</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Reviewed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {reviewed.map((r) => (
                <tr key={r.id} className="text-slate-600">
                  <td className="py-3">
                    {format(new Date(r.start_date + 'T00:00:00'), 'MMM d')} – {format(new Date(r.end_date + 'T00:00:00'), 'MMM d, yyyy')}
                  </td>
                  <td className="py-3">{r.reason || <span className="italic text-slate-400">—</span>}</td>
                  <td className="py-3"><StatusBadge status={r.status} /></td>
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
            {reviewed.map((r) => (
              <div key={r.id} className="p-3 bg-slate-50 rounded-lg">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-slate-800 text-sm">
                    {format(new Date(r.start_date + 'T00:00:00'), 'MMM d')} – {format(new Date(r.end_date + 'T00:00:00'), 'MMM d')}
                  </p>
                  <StatusBadge status={r.status} />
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

      {/* Request modal */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="Request Time Off">
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Start Date</label>
              <input
                type="date"
                className="input w-full"
                value={form.start_date}
                onChange={(e) => setForm((f) => ({ ...f, start_date: e.target.value }))}
              />
            </div>
            <div>
              <label className="label">End Date</label>
              <input
                type="date"
                className="input w-full"
                min={form.start_date}
                value={form.end_date}
                onChange={(e) => setForm((f) => ({ ...f, end_date: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="label">Reason (optional)</label>
            <textarea
              className="input w-full h-24 resize-none"
              placeholder="Personal appointment, vacation, etc."
              value={form.reason}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setShowForm(false)}>Cancel</button>
            <button
              className="btn-primary"
              disabled={!form.start_date || !form.end_date || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              {createMutation.isPending ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
