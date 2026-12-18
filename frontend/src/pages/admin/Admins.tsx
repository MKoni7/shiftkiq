import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Shield, Plus, X } from 'lucide-react'
import { adminApi, AdminAccount } from '../../api/admin'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { useAuthStore } from '../../store/authStore'
import { getApiError } from '../../lib/utils'
import { showErrorToast, showToast } from '../../lib/toast'

export default function Admins() {
  const queryClient = useQueryClient()
  const { user: currentUser } = useAuthStore()
  const [showCreate, setShowCreate] = useState(false)

  const { data: admins = [], isLoading } = useQuery({
    queryKey: ['admin-admins'],
    queryFn: adminApi.listAdmins,
  })

  const createMut = useMutation({
    mutationFn: adminApi.createAdmin,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-admins'] })
      showToast('Admin account created')
      setShowCreate(false)
    },
    onError: (err: unknown) => showErrorToast(getApiError(err, 'Failed to create admin')),
  })

  const toggleMut = useMutation({
    mutationFn: adminApi.toggleAdmin,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-admins'] })
      showToast('Admin status updated')
    },
    onError: (err: unknown) => showErrorToast(getApiError(err, 'Failed to update admin')),
  })

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-800">Admin Accounts</h2>
          <p className="text-slate-500 text-sm mt-1 hidden sm:block">Manage system administrator accounts.</p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2 shrink-0">
          <Plus size={16} /> <span className="hidden sm:inline">New Admin</span><span className="sm:hidden">Add</span>
        </button>
      </div>

      {/* Desktop table */}
      <div className="card overflow-hidden hidden sm:block">
        <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <th className="px-5 py-3">Name</th>
              <th className="px-5 py-3">Email</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {admins.map((a: AdminAccount) => (
              <tr key={a.id} className="hover:bg-slate-50/60">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-sm font-bold uppercase">
                      {a.first_name[0]}
                    </div>
                    <div>
                      <p className="font-medium text-slate-800">{a.full_name}</p>
                      {a.id === currentUser?.id && (
                        <span className="text-xs text-red-500 font-medium">You</span>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3 text-sm text-slate-600">{a.email}</td>
                <td className="px-5 py-3">
                  <span className={`badge ${a.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {a.is_active ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="px-5 py-3 text-right">
                  {a.id !== currentUser?.id && (
                    <button
                      onClick={() => toggleMut.mutate(a.id)}
                      className={`text-xs font-medium ${a.is_active ? 'text-red-600 hover:text-red-800' : 'text-green-600 hover:text-green-800'}`}
                    >
                      {a.is_active ? 'Disable' : 'Enable'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {admins.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-10 text-center text-slate-400">
                  No admin accounts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      {/* Mobile card list */}
      <div className="sm:hidden space-y-3">
        {admins.length === 0 && (
          <div className="card p-6 text-center text-slate-400 text-sm">No admin accounts found.</div>
        )}
        {admins.map((a: AdminAccount) => (
          <div key={a.id} className="card p-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center text-sm font-bold uppercase shrink-0">
                {a.first_name[0]}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-800 truncate">{a.full_name}</p>
                  {a.id === currentUser?.id && (
                    <span className="text-xs text-red-500 font-medium shrink-0">You</span>
                  )}
                </div>
                <p className="text-sm text-slate-500 truncate mt-0.5">{a.email}</p>
                <div className="flex items-center justify-between mt-2">
                  <span className={`badge ${a.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {a.is_active ? 'Active' : 'Disabled'}
                  </span>
                  {a.id !== currentUser?.id && (
                    <button
                      onClick={() => toggleMut.mutate(a.id)}
                      className={`text-sm font-medium px-3 py-1 rounded-lg transition-colors ${
                        a.is_active
                          ? 'text-red-600 hover:bg-red-50'
                          : 'text-green-600 hover:bg-green-50'
                      }`}
                    >
                      {a.is_active ? 'Disable' : 'Enable'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Create Admin Modal */}
      {showCreate && <CreateAdminModal onClose={() => setShowCreate(false)} onSubmit={(d) => createMut.mutate(d)} loading={createMut.isPending} />}
    </div>
  )
}

function CreateAdminModal({
  onClose,
  onSubmit,
  loading,
}: {
  onClose: () => void
  onSubmit: (data: { email: string; password: string; first_name: string; last_name: string }) => void
  loading: boolean
}) {
  const [form, setForm] = useState({ email: '', password: '', first_name: '', last_name: '' })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(form)
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-start sm:items-center justify-center z-50 overflow-y-auto p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-5 sm:p-6 my-8 sm:my-0">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <Shield size={20} className="text-red-600" />
            <h3 className="text-lg font-bold text-slate-800">New Admin Account</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={20} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">First Name</label>
              <input className="input" required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            </div>
            <div>
              <label className="label">Last Name</label>
              <input className="input" required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={loading} className="btn-primary">
              {loading ? 'Creating…' : 'Create Admin'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
