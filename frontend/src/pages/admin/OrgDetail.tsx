import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, PlusCircle, UserX, UserCheck, Eye, CreditCard, Gift, XCircle, KeyRound } from 'lucide-react'
import { adminApi, type AdminOrgUser } from '../../api/admin'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { getApiError } from '../../lib/utils'
import { useForm } from 'react-hook-form'
import { useAuthStore } from '../../store/authStore'
import { Modal } from '../../ui'
import { useConfirm } from '../../components/common/ConfirmDialog'
import { showErrorToast, showToast } from '../../lib/toast'

interface UserForm {
  email: string
  password: string
  first_name: string
  last_name: string
  role: string
  phone: string
  hourly_rate: number
  max_hours_per_week: number
}

export default function OrgDetail() {
  const [askConfirm, confirmDialog] = useConfirm()
  const { orgId } = useParams<{ orgId: string }>()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [showGrant, setShowGrant] = useState(false)
  const [resetTarget, setResetTarget] = useState<AdminOrgUser | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const { register, handleSubmit, reset } = useForm<UserForm>({ defaultValues: { role: 'worker', max_hours_per_week: 40 } })
  const grantForm = useForm<{ plan: string; employee_limit: string }>({ defaultValues: { plan: 'standard', employee_limit: '' } })

  const { data: orgs = [] } = useQuery({ queryKey: ['admin-orgs'], queryFn: adminApi.listOrgs })
  const org = orgs.find((o) => o.id === orgId)

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin-org-users', orgId],
    queryFn: () => adminApi.listOrgUsers(orgId!),
    enabled: !!orgId,
  })

  const addMut = useMutation({
    mutationFn: (data: UserForm) =>
      adminApi.addUserToOrg(orgId!, {
        email: data.email,
        password: data.password,
        first_name: data.first_name,
        last_name: data.last_name,
        role: data.role,
        phone: data.phone || undefined,
        hourly_rate: data.hourly_rate || undefined,
        max_hours_per_week: data.max_hours_per_week,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-org-users', orgId] })
      qc.invalidateQueries({ queryKey: ['admin-orgs'] })
      qc.invalidateQueries({ queryKey: ['admin-stats'] })
      showToast('User added')
      setShowAdd(false)
      reset()
    },
    onError: (e: unknown) => showErrorToast(getApiError(e, 'Failed to add user')),
  })

  const toggleMut = useMutation({
    mutationFn: adminApi.toggleUser,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-org-users', orgId] })
      qc.invalidateQueries({ queryKey: ['admin-stats'] })
    },
  })

  const handleImpersonate = async (userId: string) => {
    try {
      const data = await adminApi.impersonate(userId)
      useAuthStore.getState().startImpersonation(data.access_token, data.user)
      const dest = data.user.role === 'manager' || data.user.role === 'owner' ? '/manager/dashboard' : '/worker/dashboard'
      navigate(dest)
    } catch (e: unknown) {
      showErrorToast(getApiError(e, 'Failed to impersonate user'))
    }
  }

  const grantMut = useMutation({
    mutationFn: (data: { plan: string; employee_limit: string }) => {
      const payload: { plan: string; employee_limit?: number } = { plan: data.plan }
      if (data.employee_limit) payload.employee_limit = Number(data.employee_limit)
      return adminApi.grantSubscription(orgId!, payload)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-orgs'] })
      showToast('Subscription granted')
      setShowGrant(false)
      grantForm.reset()
    },
    onError: (e: unknown) => showErrorToast(getApiError(e, 'Failed to grant subscription')),
  })

  const revokeMut = useMutation({
    mutationFn: () => adminApi.revokeSubscription(orgId!),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-orgs'] })
      showToast('Subscription revoked')
    },
    onError: (e: unknown) => showErrorToast(getApiError(e, 'Failed to revoke subscription')),
  })

  const resetPwMut = useMutation({
    mutationFn: (data: { userId: string; password: string }) =>
      adminApi.resetUserPassword(data.userId, data.password),
    onSuccess: () => {
      showToast('Password updated')
      setResetTarget(null)
      setNewPassword('')
    },
    onError: (e: unknown) => showErrorToast(getApiError(e, 'Failed to reset password')),
  })

  if (isLoading) return <PageLoader />

  const managers = users.filter((u: AdminOrgUser) => u.role === 'manager' || u.role === 'owner')
  const workers = users.filter((u: AdminOrgUser) => u.role === 'worker')

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <button className="p-1.5 rounded hover:bg-slate-100" onClick={() => navigate('/admin/organizations')}>
          <ArrowLeft size={20} />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-slate-800">{org?.name ?? 'Organization'}</h2>
          <p className="text-slate-500 text-sm">{users.length} user{users.length !== 1 ? 's' : ''} • Invite: <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs font-mono">{org?.invite_code}</code></p>
        </div>
        <div className="ml-auto">
          <button className="btn-primary flex items-center gap-2" onClick={() => setShowAdd(true)}>
            <PlusCircle size={16} /> Add User
          </button>
        </div>
      </div>

      {/* Subscription */}
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <h3 className="section-title flex items-center gap-2"><CreditCard size={16} /> Subscription</h3>
          <div className="flex items-center gap-2">
            <button className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg font-medium bg-green-50 text-green-700 hover:bg-green-100" onClick={() => setShowGrant(true)}>
              <Gift size={14} /> Grant Plan
            </button>
            {confirmDialog}
            {org?.subscription_status && org.subscription_status !== 'canceled' && (
              <button
                className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg font-medium bg-red-50 text-red-600 hover:bg-red-100"
                onClick={() => askConfirm({ title: 'Revoke this subscription?', body: 'The organization loses its paid plan immediately.', confirmLabel: 'Revoke subscription' }, () => revokeMut.mutate())}
              >
                <XCircle size={14} /> Revoke
              </button>
            )}
          </div>
        </div>
        {org?.subscription_plan ? (
          <div className="mt-3 flex items-center gap-4">
            <span className="text-lg font-bold text-indigo-600 capitalize">{org.subscription_plan}</span>
            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
              org.subscription_status === 'active' ? 'bg-green-100 text-green-800' :
              org.subscription_status === 'trialing' ? 'bg-blue-100 text-blue-800' :
              org.subscription_status === 'past_due' ? 'bg-yellow-100 text-yellow-800' :
              'bg-red-100 text-red-800'
            }`}>
              {org.subscription_status}
            </span>
            <span className="text-sm text-slate-500">
              {org.subscription_employee_limit === 9999 ? 'Unlimited' : `${org.subscription_employee_limit}`} employees
            </span>
          </div>
        ) : (
          <p className="mt-3 text-sm text-slate-400">No subscription — click "Grant Plan" to give them one.</p>
        )}
      </div>

      {/* Managers */}
      <div className="card p-5">
        <h3 className="section-title mb-4">Managers / Owners ({managers.length})</h3>
        {managers.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-4">No managers</p>
        ) : (
          <div className="space-y-2">
            {managers.map((u: AdminOrgUser) => (
              <UserRow key={u.id} user={u} onToggle={() => toggleMut.mutate(u.id)} onImpersonate={() => handleImpersonate(u.id)} onResetPassword={() => setResetTarget(u)} />
            ))}
          </div>
        )}
      </div>

      {/* Workers */}
      <div className="card p-5">
        <h3 className="section-title mb-4">Workers ({workers.length})</h3>
        {workers.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-4">No workers</p>
        ) : (
          <div className="space-y-2">
            {workers.map((u: AdminOrgUser) => (
              <UserRow key={u.id} user={u} onToggle={() => toggleMut.mutate(u.id)} onImpersonate={() => handleImpersonate(u.id)} onResetPassword={() => setResetTarget(u)} />
            ))}
          </div>
        )}
      </div>

      {/* Add User Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add User to Organization">
        <form onSubmit={handleSubmit((d) => addMut.mutate(d))} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">First Name</label>
              <input className="input w-full" {...register('first_name', { required: true })} />
            </div>
            <div>
              <label className="label">Last Name</label>
              <input className="input w-full" {...register('last_name', { required: true })} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Email</label>
              <input className="input w-full" type="email" {...register('email', { required: true })} />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input w-full" type="password" {...register('password', { required: true })} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="label">Role</label>
              <select className="input w-full" {...register('role')}>
                <option value="worker">Worker</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <div>
              <label className="label">Hourly Rate</label>
              <input className="input w-full" type="number" step="0.01" {...register('hourly_rate', { valueAsNumber: true })} />
            </div>
            <div>
              <label className="label">Max Hours/Week</label>
              <input className="input w-full" type="number" {...register('max_hours_per_week', { valueAsNumber: true })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowAdd(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={addMut.isPending}>
              {addMut.isPending ? 'Adding...' : 'Add User'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Grant Subscription Modal */}
      <Modal open={showGrant} onClose={() => setShowGrant(false)} title="Grant Subscription">
        <form onSubmit={grantForm.handleSubmit((d) => grantMut.mutate(d))} className="space-y-4">
          <div>
            <label className="label">Plan</label>
            <select className="input w-full" {...grantForm.register('plan')}>
              <option value="standard">Standard (100 employees)</option>
              <option value="enterprise">Enterprise (unlimited)</option>
            </select>
          </div>
          <div>
            <label className="label">Employee Limit Override <span className="text-slate-400 font-normal">(optional)</span></label>
            <input className="input w-full" type="number" placeholder="Leave blank to use plan default" {...grantForm.register('employee_limit')} />
          </div>
          <p className="text-xs text-slate-500">This will immediately activate the subscription for free — no Stripe payment required.</p>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowGrant(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={grantMut.isPending}>
              {grantMut.isPending ? 'Granting...' : 'Grant Subscription'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal open={!!resetTarget} onClose={() => { setResetTarget(null); setNewPassword('') }} title={`Reset Password — ${resetTarget?.full_name}`}>
        <form onSubmit={(e) => { e.preventDefault(); if (resetTarget && newPassword.length >= 6) resetPwMut.mutate({ userId: resetTarget.id, password: newPassword }) }} className="space-y-4">
          <div>
            <label className="label">New Password</label>
            <input className="input w-full" type="password" placeholder="Min 6 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoFocus />
          </div>
          <p className="text-xs text-slate-500">This will immediately change the user's password. They will need to log in again with the new password.</p>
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

function UserRow({ user, onToggle, onImpersonate, onResetPassword }: { user: AdminOrgUser; onToggle: () => void; onImpersonate: () => void; onResetPassword: () => void }) {
  return (
    <div className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
      <div>
        <div className="flex items-center gap-2">
          <p className="font-medium text-slate-800">{user.full_name}</p>
          {!user.is_active && <span className="badge bg-red-100 text-red-600 text-xs">Inactive</span>}
        </div>
        <p className="text-xs text-slate-500 mt-0.5">
          {user.email}
          {user.worker_type_name && <> • {user.worker_type_name}</>}
          {user.hourly_rate ? <> • ${user.hourly_rate}/hr</> : null}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onResetPassword}
          className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg font-medium bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
        >
          <KeyRound size={14} /> Password
        </button>
        {user.is_active && (
          <button
            onClick={onImpersonate}
            className="flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg font-medium bg-amber-50 text-amber-700 hover:bg-amber-100"
          >
            <Eye size={14} /> View As
          </button>
        )}
        <button
          onClick={onToggle}
          className={`flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg font-medium ${user.is_active ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'}`}
        >
          {user.is_active ? <><UserX size={14} /> Deactivate</> : <><UserCheck size={14} /> Activate</>}
        </button>
      </div>
    </div>
  )
}
