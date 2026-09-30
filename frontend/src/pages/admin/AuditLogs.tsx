import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, Filter, ChevronLeft, ChevronRight, Building2, Search } from 'lucide-react'
import { adminApi, type AdminAuditLog } from '../../api/admin'
import { PageLoader } from '../../components/common/LoadingSpinner'

const ACTION_COLORS: Record<string, string> = {
  create: 'bg-green-100 text-green-700',
  update: 'bg-blue-100 text-blue-700',
  delete: 'bg-red-100 text-red-700',
  publish: 'bg-purple-100 text-purple-700',
}

export default function AdminAuditLogs() {
  const [orgId, setOrgId] = useState('')
  const [entityType, setEntityType] = useState('')
  const [action, setAction] = useState('')
  const [page, setPage] = useState(0)
  const limit = 30

  const { data: filters } = useQuery({
    queryKey: ['admin-audit-filters'],
    queryFn: adminApi.getAuditFilters,
  })

  const { data: orgs = [] } = useQuery({
    queryKey: ['admin-orgs'],
    queryFn: adminApi.listOrgs,
  })

  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs', orgId, entityType, action, page],
    queryFn: () =>
      adminApi.listAuditLogs({
        org_id: orgId || undefined,
        entity_type: entityType || undefined,
        action: action || undefined,
        limit,
        offset: page * limit,
      }),
  })

  const totalPages = data ? Math.ceil(data.total / limit) : 0

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Audit Logs</h2>
        <p className="text-slate-500 text-sm mt-1">View all activity across every organization.</p>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex items-center gap-2 mb-3">
          <Filter size={16} className="text-slate-400" />
          <span className="text-sm font-medium text-slate-600">Filters</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            className="input"
            value={orgId}
            onChange={(e) => { setOrgId(e.target.value); setPage(0) }}
          >
            <option value="">All Organizations</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          <select
            className="input"
            value={entityType}
            onChange={(e) => { setEntityType(e.target.value); setPage(0) }}
          >
            <option value="">All Entity Types</option>
            {filters?.entity_types.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            className="input"
            value={action}
            onChange={(e) => { setAction(e.target.value); setPage(0) }}
          >
            <option value="">All Actions</option>
            {filters?.actions.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Results */}
      {isLoading ? (
        <PageLoader />
      ) : !data || data.logs.length === 0 ? (
        <div className="card p-12 text-center">
          <FileText size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">No audit logs found matching your filters.</p>
        </div>
      ) : (
        <>
          <div className="text-sm text-slate-500 mb-2">{data.total.toLocaleString()} total log{data.total !== 1 ? 's' : ''}</div>
          <div className="space-y-2">
            {data.logs.map((log) => (
              <LogRow key={log.id} log={log} />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                className="btn-secondary flex items-center gap-1"
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="text-sm text-slate-500">
                Page {page + 1} of {totalPages}
              </span>
              <button
                className="btn-secondary flex items-center gap-1"
                disabled={page >= totalPages - 1}
                onClick={() => setPage(page + 1)}
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function LogRow({ log }: { log: AdminAuditLog }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div
      className="card p-4 cursor-pointer hover:bg-slate-50 transition-colors"
      onClick={() => log.details && setExpanded(!expanded)}
    >
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${ACTION_COLORS[log.action] ?? 'bg-slate-100 text-slate-600'}`}>
              {log.action}
            </span>
            <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
              {log.entity_type}
            </span>
            <span className="flex items-center gap-1 text-xs text-slate-400">
              <Building2 size={12} />
              {log.organization_name}
            </span>
          </div>
          <p className="text-sm text-slate-700">{log.description}</p>
          <p className="text-xs text-slate-400 mt-1">
            {log.user_name ?? 'System'} &bull; {new Date(log.created_at).toLocaleString()}
          </p>
        </div>
        {log.details && (
          <span className="text-xs text-slate-400 shrink-0">{expanded ? '▼' : '▶'}</span>
        )}
      </div>
      {expanded && log.details && (
        <pre className="mt-3 p-3 bg-slate-100 rounded text-xs text-slate-600 overflow-x-auto max-h-48">
          {JSON.stringify(log.details, null, 2)}
        </pre>
      )}
    </div>
  )
}
