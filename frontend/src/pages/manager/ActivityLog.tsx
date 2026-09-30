import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { History, ChevronLeft, ChevronRight, Filter } from 'lucide-react'
import { format } from 'date-fns'
import { auditApi, type AuditLogEntry } from '../../api/audit'
import { PageLoader } from '../../components/common/LoadingSpinner'

const ENTITY_TYPES = [
  { value: '', label: 'All types' },
  { value: 'shift', label: 'Shifts' },
  { value: 'shift_template', label: 'Shift Templates' },
  { value: 'schedule', label: 'Schedules' },
  { value: 'availability', label: 'Availability' },
  { value: 'availability_template', label: 'Availability Templates' },
  { value: 'time_off', label: 'Time Off' },
  { value: 'shift_swap', label: 'Shift Swaps' },
  { value: 'shift_bid', label: 'Shift Bids' },
  { value: 'employee', label: 'Employees' },
]

const ACTION_COLORS: Record<string, string> = {
  create: 'bg-green-100 text-green-700',
  update: 'bg-blue-100 text-blue-700',
  delete: 'bg-red-100 text-red-700',
  publish: 'bg-purple-100 text-purple-700',
  override: 'bg-amber-100 text-amber-700',
  release: 'bg-orange-100 text-orange-700',
  claim: 'bg-teal-100 text-teal-700',
  approved: 'bg-green-100 text-green-700',
  denied: 'bg-red-100 text-red-700',
  accept: 'bg-green-100 text-green-700',
  deactivate: 'bg-red-100 text-red-700',
}

const PAGE_SIZE = 30

export default function ActivityLog() {
  const [entityType, setEntityType] = useState('')
  const [page, setPage] = useState(0)

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', entityType, page],
    queryFn: () =>
      auditApi.list({
        entity_type: entityType || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      }),
  })

  const logs = data?.logs ?? []
  const total = data?.total ?? 0
  const totalPages = Math.ceil(total / PAGE_SIZE)

  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Activity Log</h1>
        <p className="text-slate-500 text-sm mt-1">Audit trail of all changes in your organization.</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
        <div className="flex items-center gap-2">
          <Filter size={16} className="text-slate-400" />
          <select
            value={entityType}
            onChange={(e) => { setEntityType(e.target.value); setPage(0) }}
            className="input text-sm py-1.5"
          >
            {ENTITY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        <span className="text-xs text-slate-400">{total} record{total !== 1 ? 's' : ''}</span>
      </div>

      {isLoading && <PageLoader />}

      {!isLoading && logs.length === 0 && (
        <div className="card p-12 text-center text-slate-400">
          <History size={32} className="mx-auto mb-2 text-slate-300" />
          <p className="font-medium">No activity yet</p>
          <p className="text-sm mt-1">Changes to shifts, schedules, and availability will appear here.</p>
        </div>
      )}

      {/* Desktop table */}
      {logs.length > 0 && (
        <>
          <div className="card overflow-hidden hidden sm:block">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">When</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">User</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Action</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Type</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <LogRow key={log.id} log={log} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden space-y-2">
            {logs.map((log) => (
              <LogCard key={log.id} log={log} />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="btn-secondary p-2 disabled:opacity-40"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-sm text-slate-500">
                Page {page + 1} of {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page >= totalPages - 1}
                className="btn-secondary p-2 disabled:opacity-40"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function LogRow({ log }: { log: AuditLogEntry }) {
  const colorClass = ACTION_COLORS[log.action] ?? 'bg-slate-100 text-slate-600'
  return (
    <tr className="hover:bg-slate-50">
      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
        {format(new Date(log.created_at), 'MMM d, h:mm a')}
      </td>
      <td className="px-4 py-3 text-sm font-medium text-slate-800 whitespace-nowrap">
        {log.user_name ?? '—'}
      </td>
      <td className="px-4 py-3">
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${colorClass}`}>
          {log.action}
        </span>
      </td>
      <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
        {log.entity_type.replace(/_/g, ' ')}
      </td>
      <td className="px-4 py-3 text-sm text-slate-600 max-w-sm truncate" title={log.description}>
        {log.description}
      </td>
    </tr>
  )
}

function LogCard({ log }: { log: AuditLogEntry }) {
  const colorClass = ACTION_COLORS[log.action] ?? 'bg-slate-100 text-slate-600'
  return (
    <div className="card p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${colorClass}`}>
          {log.action}
        </span>
        <span className="text-xs text-slate-400">
          {format(new Date(log.created_at), 'MMM d, h:mm a')}
        </span>
      </div>
      <p className="text-sm text-slate-800">{log.description}</p>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <span>{log.user_name}</span>
        <span>·</span>
        <span>{log.entity_type.replace(/_/g, ' ')}</span>
      </div>
    </div>
  )
}
