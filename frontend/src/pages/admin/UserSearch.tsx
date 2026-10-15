import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Search, Users, Building2, ChevronLeft, ChevronRight, Eye,
  UserX, UserCheck, KeyRound, Mail, Shield,
} from 'lucide-react'
import { adminApi, type AdminSearchUser } from '../../api/admin'
import { useAuthStore } from '../../store/authStore'
import { useNavigate } from 'react-router-dom'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { Modal } from '../../ui'
import { showErrorToast, showToast } from '../../lib/toast'

const ROLE_BADGES: Record<string, string> = {
  owner: 'bg-amber-100 text-amber-700',
  manager: 'bg-indigo-100 text-indigo-700',
  worker: 'bg-blue-100 text-blue-700',
}

export default function UserSearch() {
  const qc = useQueryClient()
  const { setAuth } = useAuthStore()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [orgId, setOrgId] = useState('')
  const [page, setPage] = useState(0)
  const limit = 30

  const [resetTarget, setResetTarget] = useState<AdminSearchUser | null>(null)
  const [newPassword, setNewPassword] = useState('')

  const { data: orgs = [] } = useQuery({
    queryKey: ['admin-orgs'],
    queryFn: adminApi.listOrgs,
  })

  const { data, isLoading } = useQuery({
    queryKey: ['admin-user-search', query, role, activeFilter, orgId, page],
    queryFn: () =>
      adminApi.searchUsers({
        q: query || undefined,
        role: role || undefined,
        is_active: activeFilter === '' ? undefined : activeFilter === 'true',
        org_id: orgId || undefined,
        limit,
        offset: page * limit,
      }),
  })

  const toggleMut = useMutation({
    mutationFn: (userId: string) => adminApi.toggleUser(userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-user-search'] }),
  })

  const resetPwMut = useMutation({
    mutationFn: ({ userId, password }: { userId: string; password: string }) =>
      adminApi.resetUserPassword(userId, password),
    onSuccess: () => { setResetTarget(null); setNewPassword('') },
  })

  const roleMut = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: 'worker' | 'manager' | 'owner' }) =>
      adminApi.updateUserRole(userId, role),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['admin-user-search'] })
      showToast(`Role updated to ${vars.role}`)
    },
    onError: () => showErrorToast('Failed to update role'),
  })

  const handleImpersonate = async (user: AdminSearchUser) => {
    const result = await adminApi.impersonate(user.id)
    setAuth(result.access_token, result.user)
    navigate(result.user.role === 'manager' || result.user.role === 'owner' ? '/manager' : '/worker')
  }

  const totalPages = data ? Math.ceil(data.total / limit) : 0

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">User Search</h2>
        <p className="text-slate-500 text-sm mt-1">Find and manage users across all organizations.</p>
      </div>

      {/* Search & Filters */}
      <div className="card p-4 space-y-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input w-full pl-10"
            placeholder="Search by name or email..."
            value={query}
            onChange={(e) => { setQuery(e.target.value); setPage(0) }}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select className="input" value={orgId} onChange={(e) => { setOrgId(e.target.value); setPage(0) }}>
            <option value="">All Organizations</option>
            {orgs.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
          <select className="input" value={role} onChange={(e) => { setRole(e.target.value); setPage(0) }}>
            <option value="">All Roles</option>
            <option value="owner">Owner</option>
            <option value="manager">Manager</option>
            <option value="worker">Worker</option>
          </select>
          <select className="input" value={activeFilter} onChange={(e) => { setActiveFilter(e.target.value); setPage(0) }}>
            <option value="">Active & Inactive</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Results */}
      {isLoading ? (
        <PageLoader />
      ) : !data || data.users.length === 0 ? (
        <div className="card p-12 text-center">
          <Users size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">No users found.</p>
        </div>
      ) : (
        <>
          <div className="text-sm text-slate-500">{data.total.toLocaleString()} user{data.total !== 1 ? 's' : ''} found</div>
          <div className="space-y-2">
            {data.users.map((u) => (
              <div key={u.id} className="card p-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 text-slate-500 font-bold text-sm shrink-0">
                    {u.first_name[0]}{u.last_name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-slate-800">{u.full_name}</p>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${ROLE_BADGES[u.role] ?? 'bg-slate-100 text-slate-600'}`}>
                        {u.role}
                      </span>
                      {!u.is_active && (
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-600">Inactive</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-3 flex-wrap">
                      <span className="flex items-center gap-1"><Mail size={12} /> {u.email}</span>
                      <span className="flex items-center gap-1"><Building2 size={12} /> {u.organization_name}</span>
                      {u.worker_type_name && <span>{u.worker_type_name}</span>}
                      {u.hourly_rate && <span>${u.hourly_rate}/hr</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(u.role === 'manager' || u.role === 'owner') && (
                      <button
                        onClick={() => roleMut.mutate({ userId: u.id, role: u.role === 'manager' ? 'owner' : 'manager' })}
                        disabled={roleMut.isPending}
                        className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-medium bg-violet-50 text-violet-700 hover:bg-violet-100 disabled:opacity-50"
                        title={u.role === 'manager' ? 'Promote to Owner' : 'Change to Manager'}
                      >
                        <Shield size={13} />
                        {u.role === 'manager' ? 'Make Owner' : 'Make Manager'}
                      </button>
                    )}
                    <button
                      onClick={() => setResetTarget(u)}
                      className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-medium bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
                      title="Reset Password"
                    >
                      <KeyRound size={13} />
                    </button>
                    {u.is_active && (
                      <button
                        onClick={() => handleImpersonate(u)}
                        className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-medium bg-amber-50 text-amber-700 hover:bg-amber-100"
                        title="View As"
                      >
                        <Eye size={13} />
                      </button>
                    )}
                    <button
                      onClick={() => toggleMut.mutate(u.id)}
                      className={`flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg font-medium ${u.is_active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'}`}
                      title={u.is_active ? 'Deactivate' : 'Activate'}
                    >
                      {u.is_active ? <UserX size={13} /> : <UserCheck size={13} />}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button className="btn-secondary flex items-center gap-1" disabled={page === 0} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={16} /> Previous
              </button>
              <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
              <button className="btn-secondary flex items-center gap-1" disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>
                Next <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}

      {/* Reset Password Modal */}
      <Modal open={!!resetTarget} onClose={() => { setResetTarget(null); setNewPassword('') }} title={`Reset Password — ${resetTarget?.full_name}`}>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (resetTarget && newPassword.length >= 6) resetPwMut.mutate({ userId: resetTarget.id, password: newPassword })
          }}
          className="space-y-4"
        >
          <div>
            <label className="label">New Password</label>
            <input className="input w-full" type="password" placeholder="Min 6 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoFocus />
          </div>
          <p className="text-xs text-slate-500">This will immediately change the user's password.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => { setResetTarget(null); setNewPassword('') }}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={resetPwMut.isPending || newPassword.length < 6}>
              {resetPwMut.isPending ? 'Updating...' : 'Reset Password'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
