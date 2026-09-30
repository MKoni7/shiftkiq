import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { PlusCircle, Power, ExternalLink, Copy } from 'lucide-react'
import { adminApi, type AdminOrg } from '../../api/admin'
import Modal from '../../components/common/Modal'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { getApiError } from '../../lib/utils'
import toast from 'react-hot-toast'
import { useForm } from 'react-hook-form'

interface OrgForm {
  name: string
  slug: string
  timezone: string
  owner_email: string
  owner_password: string
  owner_first_name: string
  owner_last_name: string
}

export default function Organizations() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [showCreate, setShowCreate] = useState(false)
  const { register, handleSubmit, reset } = useForm<OrgForm>({ defaultValues: { timezone: 'America/New_York' } })

  const { data: orgs = [], isLoading } = useQuery({
    queryKey: ['admin-orgs'],
    queryFn: adminApi.listOrgs,
  })

  const createMut = useMutation({
    mutationFn: (data: OrgForm) =>
      adminApi.createOrg({
        org: { name: data.name, slug: data.slug, timezone: data.timezone },
        owner: { email: data.owner_email, password: data.owner_password, first_name: data.owner_first_name, last_name: data.owner_last_name },
      }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-orgs'] }); qc.invalidateQueries({ queryKey: ['admin-stats'] }); toast.success('Organization created'); setShowCreate(false); reset() },
    onError: (e: unknown) => toast.error(getApiError(e, 'Failed to create')),
  })

  const toggleMut = useMutation({
    mutationFn: adminApi.toggleOrg,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-orgs'] }); qc.invalidateQueries({ queryKey: ['admin-stats'] }) },
  })

  const copyInvite = (code: string) => {
    navigator.clipboard.writeText(code)
    toast.success('Invite code copied')
  }

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Organizations</h2>
          <p className="text-slate-500 text-sm mt-1">Create and manage company accounts.</p>
        </div>
        <button className="btn-primary flex items-center gap-2" onClick={() => setShowCreate(true)}>
          <PlusCircle size={16} /> New Organization
        </button>
      </div>

      {orgs.length === 0 ? (
        <div className="card p-12 text-center text-slate-400">
          <p className="font-medium">No organizations yet</p>
          <p className="text-sm mt-1">Create the first company account to get started.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {orgs.map((org: AdminOrg) => (
            <div key={org.id} className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 flex-wrap">
                  <h3 className="text-lg font-semibold text-slate-800">{org.name}</h3>
                  <span className={`badge text-xs ${org.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {org.is_active ? 'Active' : 'Disabled'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-1 mt-2 text-sm text-slate-500">
                  <span>Slug: <strong className="text-slate-700">{org.slug}</strong></span>
                  <span>Owner: <strong className="text-slate-700">{org.owner_name ?? '—'}</strong> {org.owner_email && `(${org.owner_email})`}</span>
                  <span>Users: <strong className="text-slate-700">{org.user_count}</strong></span>
                  <span className="flex items-center gap-1">
                    Invite: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">{org.invite_code}</code>
                    <button onClick={() => copyInvite(org.invite_code)} className="text-slate-400 hover:text-slate-600"><Copy size={12} /></button>
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="btn-secondary text-sm flex items-center gap-1.5"
                  onClick={() => navigate(`/admin/organizations/${org.id}`)}
                >
                  <ExternalLink size={14} /> Manage Users
                </button>
                <button
                  className={`text-sm flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium ${org.is_active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'}`}
                  onClick={() => toggleMut.mutate(org.id)}
                >
                  <Power size={14} /> {org.is_active ? 'Disable' : 'Enable'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Organization Modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title="New Organization" size="lg">
        <form onSubmit={handleSubmit((d) => createMut.mutate(d))} className="space-y-5">
          <div>
            <h4 className="text-sm font-semibold text-slate-700 mb-3">Company Details</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Company Name</label>
                <input className="input w-full" {...register('name', { required: true })} placeholder="Acme Corp" />
              </div>
              <div>
                <label className="label">Slug (URL-safe)</label>
                <input className="input w-full" {...register('slug', { required: true })} placeholder="acme-corp" />
              </div>
            </div>
            <div className="mt-3">
              <label className="label">Timezone</label>
              <input className="input w-full" {...register('timezone')} />
            </div>
          </div>

          <hr className="border-slate-100" />

          <div>
            <h4 className="text-sm font-semibold text-slate-700 mb-3">Owner Account</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">First Name</label>
                <input className="input w-full" {...register('owner_first_name', { required: true })} />
              </div>
              <div>
                <label className="label">Last Name</label>
                <input className="input w-full" {...register('owner_last_name', { required: true })} />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              <div>
                <label className="label">Email</label>
                <input className="input w-full" type="email" {...register('owner_email', { required: true })} />
              </div>
              <div>
                <label className="label">Password</label>
                <input className="input w-full" type="password" {...register('owner_password', { required: true })} />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMut.isPending}>
              {createMut.isPending ? 'Creating...' : 'Create Organization'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
