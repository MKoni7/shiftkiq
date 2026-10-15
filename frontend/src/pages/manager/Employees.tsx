import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, UserX, Search, ShieldCheck, X, Check } from 'lucide-react'
import { usersApi } from '../../api/users'
import { workerTypesApi } from '../../api/workerTypes'
import { rolesApi } from '../../api/roles'
import { rulesApi } from '../../api/schedule'
import { getApiError } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import Modal from '../../components/common/Modal'
import toast from 'react-hot-toast'
import { useForm } from 'react-hook-form'
import { useAuthStore } from '../../store/authStore'
import type { User, WorkerType } from '../../types'
import { Badge, RoleDot, StatusBadge } from '../../ui'

const ROLE_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#06b6d4', '#64748b', '#1e293b',
]

interface UserForm {
  first_name: string
  last_name: string
  email: string
  phone: string
  role: string
  is_schedulable: boolean
  worker_type_ids: string[]
  hourly_rate: number
  overtime_multiplier: number
  max_hours_per_week: number
  custom_role_id: string
}

export default function Employees() {
  const qc = useQueryClient()
  const { user: currentUser } = useAuthStore()
  const isOwner = currentUser?.role === 'owner' || currentUser?.role === 'admin'
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [editing, setEditing] = useState<User | null>(null)
  // Inline role creation state
  const [showNewRole, setShowNewRole] = useState(false)
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleColor, setNewRoleColor] = useState(ROLE_COLORS[0])
  const { register, handleSubmit, reset, setValue, watch } = useForm<UserForm>({ defaultValues: { max_hours_per_week: 40, overtime_multiplier: 1.5, role: 'worker', is_schedulable: true, worker_type_ids: [], custom_role_id: '' } })

  const { data: users = [], isLoading } = useQuery({ queryKey: ['users'], queryFn: usersApi.list })
  const { data: workerTypes = [] } = useQuery({ queryKey: ['worker-types'], queryFn: workerTypesApi.list })
  const { data: customRoles = [] } = useQuery({ queryKey: ['custom-roles'], queryFn: rolesApi.list })

  const selectedTypeIds = watch('worker_type_ids') || []
  const { data: rules } = useQuery({ queryKey: ['scheduling-settings'], queryFn: rulesApi.getSettings })
  const minWage = rules?.minimum_wage_today ?? 0
  const rateInput = Number(watch('hourly_rate') || 0)

  const createMut = useMutation({
    mutationFn: (d: UserForm) => usersApi.create({
      ...d,
      worker_type_ids: d.worker_type_ids,
      role: d.role as User['role'],
      custom_role_id: d.custom_role_id || undefined,
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('Employee added'); setShowAdd(false); reset() },
    onError: (e: unknown) => toast.error(getApiError(e, 'Failed')),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<UserForm> }) => {
      const clean: Record<string, unknown> = { ...data, role: data.role as User['role'] | undefined }
      if (clean.hourly_rate === '' || clean.hourly_rate === undefined) clean.hourly_rate = null
      else clean.hourly_rate = Number(clean.hourly_rate)
      if (clean.overtime_multiplier !== undefined) clean.overtime_multiplier = Number(clean.overtime_multiplier)
      // Treat empty string as null for custom_role_id
      if (clean.custom_role_id === '') clean.custom_role_id = null
      return usersApi.update(id, clean)
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('Updated'); setEditing(null) },
    onError: () => toast.error('Update failed'),
  })

  const deactivateMut = useMutation({
    mutationFn: usersApi.deactivate,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['users'] }); toast.success('Employee deactivated') },
  })

  const createRoleMut = useMutation({
    mutationFn: () => rolesApi.create({ name: newRoleName.trim(), color: newRoleColor }),
    onSuccess: (role) => {
      qc.invalidateQueries({ queryKey: ['custom-roles'] })
      setValue('custom_role_id', role.id)
      setNewRoleName('')
      setNewRoleColor(ROLE_COLORS[0])
      setShowNewRole(false)
      toast.success(`Role "${role.name}" created`)
    },
    onError: (e: unknown) => toast.error(getApiError(e, 'Failed to create role')),
  })

  const filtered = users.filter((u) =>
    u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase()),
  )

  const openEdit = (u: User) => {
    reset({
      first_name: u.first_name,
      last_name: u.last_name,
      email: u.email,
      phone: u.phone ?? '',
      role: u.role,
      is_schedulable: u.is_schedulable ?? true,
      worker_type_ids: u.worker_type_ids?.length ? u.worker_type_ids : (u.worker_type_id ? [u.worker_type_id] : []),
      hourly_rate: u.hourly_rate ?? ('' as unknown as number),
      overtime_multiplier: u.overtime_multiplier ?? 1.5,
      max_hours_per_week: u.max_hours_per_week,
      custom_role_id: u.custom_role_id ?? '',
    })
    setEditing(u)
  }

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="input pl-9 w-full sm:w-64"
            placeholder="Search employees…"
          />
        </div>
        <button onClick={() => { reset({ first_name: '', last_name: '', email: '', phone: '', max_hours_per_week: 40, overtime_multiplier: 1.5, role: 'worker', is_schedulable: true, worker_type_ids: [], custom_role_id: '', hourly_rate: 0 }); setShowAdd(true) }} className="btn-primary">
          <Plus size={16} /> Add Employee
        </button>
      </div>

      {/* Desktop table */}
      <div className="card overflow-hidden hidden sm:block">
        <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Name</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Role / Type</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Max hrs/wk</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Rate</th>
              <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.length === 0 && (
              <tr><td colSpan={6} className="text-center py-8 text-slate-400 text-sm">No employees found</td></tr>
            )}
            {filtered.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-900 text-sm">{u.full_name}</p>
                  <p className="text-xs text-slate-400">{u.email}</p>
                  {u.phone && <p className="text-xs text-slate-400">{u.phone}</p>}
                  {u.custom_role && (
                    <span
                      className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full mt-1"
                      style={{ backgroundColor: u.custom_role.color + '20', color: u.custom_role.color }}
                    >
                      <ShieldCheck className="w-2.5 h-2.5" />
                      {u.custom_role.name}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  {(u.worker_type_names?.length > 0 ? u.worker_type_names : u.worker_type_name ? [u.worker_type_name] : []).length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {(u.worker_type_names?.length > 0
                        ? u.worker_type_names.map((name: string, i: number) => ({ name, color: u.worker_type_colors?.[i] ?? '#6366f1' }))
                        : [{ name: u.worker_type_name!, color: u.worker_type_color ?? '#6366f1' }]
                      ).map((wt: { name: string; color: string }, i: number) => (
                        <span key={i} className="inline-flex items-center gap-1.5 text-xs">
                          <RoleDot color={wt.color} />
                          {wt.name}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 capitalize">{u.role}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-slate-600">{u.max_hours_per_week}h</td>
                <td className="px-4 py-3 text-sm text-slate-600">
                  {u.hourly_rate ? `$${u.hourly_rate}/hr` : '—'}
                  {u.hourly_rate && minWage > 0 && u.hourly_rate < minWage && (
                    <span className="block text-[11px] text-red-600">Below ${minWage.toFixed(2)} minimum</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge tone={u.is_active ? 'success' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => openEdit(u)} className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg">
                      <Pencil size={14} />
                    </button>
                    {u.is_active && (
                      <button onClick={() => deactivateMut.mutate(u.id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                        <UserX size={14} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {/* Mobile card list */}
      <div className="sm:hidden space-y-3">
        {filtered.length === 0 && (
          <div className="card p-6 text-center text-slate-400 text-sm">No employees found</div>
        )}
        {filtered.map((u) => (
          <div key={u.id} className="card p-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-800 truncate">{u.full_name}</p>
                  <Badge tone={u.is_active ? 'success' : 'neutral'}>{u.is_active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="text-sm text-slate-500 truncate mt-0.5">{u.email}</p>
                {u.phone && <p className="text-sm text-slate-500 mt-0.5">{u.phone}</p>}
                <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-500">
                  {(u.worker_type_names?.length > 0
                    ? u.worker_type_names.map((name: string, i: number) => ({ name, color: u.worker_type_colors?.[i] ?? '#6366f1' }))
                    : u.worker_type_name ? [{ name: u.worker_type_name, color: u.worker_type_color ?? '#6366f1' }] : []
                  ).length > 0 ? (
                    (u.worker_type_names?.length > 0
                      ? u.worker_type_names.map((name: string, i: number) => ({ name, color: u.worker_type_colors?.[i] ?? '#6366f1' }))
                      : [{ name: u.worker_type_name!, color: u.worker_type_color ?? '#6366f1' }]
                    ).map((wt: { name: string; color: string }, i: number) => (
                      <span key={i} className="inline-flex items-center gap-1.5">
                        <RoleDot color={wt.color} />
                        {wt.name}
                      </span>
                    ))
                  ) : (
                    <span className="capitalize">{u.role}</span>
                  )}
                  <span>{u.max_hours_per_week}h/wk</span>
                  {u.hourly_rate && <span>${u.hourly_rate}/hr</span>}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => openEdit(u)} className="p-2 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg">
                  <Pencil size={16} />
                </button>
                {u.is_active && (
                  <button onClick={() => deactivateMut.mutate(u.id)} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                    <UserX size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add / Edit modal */}
      <Modal
        isOpen={showAdd || !!editing}
        onClose={() => { setShowAdd(false); setEditing(null); setShowNewRole(false); setNewRoleName('') }}
        title={editing ? 'Edit Employee' : 'Add Employee'}
      >
        <form
          onSubmit={handleSubmit((data) => {
            if (editing) {
              updateMut.mutate({ id: editing.id, data })
            } else {
              createMut.mutate(data)
            }
          })}
          className="space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">First name</label>
              <input {...register('first_name', { required: true })} className="input" />
            </div>
            <div>
              <label className="label">Last name</label>
              <input {...register('last_name', { required: true })} className="input" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Email</label>
              <input {...register('email', { required: true })} type="email" className="input" />
            </div>
            <div>
              <label className="label">Phone <span className="text-slate-400 font-normal">(optional)</span></label>
              <input {...register('phone')} type="tel" className="input" placeholder="(555) 123-4567" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Role</label>
              <select {...register('role')} className="input" onChange={(e) => {
                const val = e.target.value
                setValue('role', val)
                // Workers default to schedulable, no auto-change for other roles
                if (val === 'worker') setValue('is_schedulable', true)
              }}>
                <option value="worker">Worker</option>
                <option value="manager">Manager</option>
                {isOwner && <option value="owner">Owner</option>}
              </select>
            </div>
            <div>
              <label className="label">Worker types</label>
              <div className="border border-slate-200 rounded-lg max-h-36 overflow-y-auto divide-y divide-slate-100">
                {workerTypes.length === 0 ? (
                  <p className="text-xs text-slate-400 p-3">No worker types defined</p>
                ) : (
                  workerTypes.map((wt: WorkerType) => (
                    <label key={wt.id} className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm">
                      <input
                        type="checkbox"
                        checked={selectedTypeIds.includes(wt.id)}
                        onChange={(e) => {
                          const current = selectedTypeIds
                          if (e.target.checked) {
                            setValue('worker_type_ids', [...current, wt.id])
                          } else {
                            setValue('worker_type_ids', current.filter((id: string) => id !== wt.id))
                          }
                        }}
                        className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                      />
                      <RoleDot color={wt.color} />
                      <span>{wt.name}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="label">Hourly rate ($)</label>
              <input {...register('hourly_rate')} type="number" step="0.01" className="input" placeholder="0.00" />
              {rateInput > 0 && minWage > 0 && rateInput < minWage && (
                <p className="text-xs text-red-600 mt-1">Below Ontario’s ${minWage.toFixed(2)}/h minimum wage</p>
              )}
            </div>
            <div>
              <label className="label">OT multiplier</label>
              <input {...register('overtime_multiplier')} type="number" step="0.1" className="input" placeholder="1.5" />
            </div>
            <div>
              <label className="label">Max hrs/week</label>
              <input {...register('max_hours_per_week')} type="number" className="input" />
            </div>
          </div>
          <div className="flex items-center gap-3 py-1">
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" {...register('is_schedulable')} className="sr-only peer" />
              <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-brand-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-600"></div>
            </label>
            <span className="text-sm text-slate-700">Include in schedule</span>
            <span className="text-xs text-slate-400">(auto-assign shifts to this person)</span>
          </div>
          {/* Privilege level with inline role creation */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label mb-0">Privilege Level <span className="text-slate-400 font-normal">(optional)</span></label>
              <button
                type="button"
                onClick={() => setShowNewRole((v) => !v)}
                className="text-xs text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1"
              >
                {showNewRole ? <><X size={12} /> Cancel</> : <><Plus size={12} /> New role</>}
              </button>
            </div>

            {showNewRole && (
              <div className="mb-2 p-3 border border-brand-200 bg-brand-50 rounded-xl space-y-2">
                <p className="text-xs font-medium text-brand-700">Create a new role</p>
                <input
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Role name (e.g. Lead, Supervisor)"
                  className="input text-sm"
                />
                <div>
                  <p className="text-xs text-slate-500 mb-1.5">Color</p>
                  <div className="flex flex-wrap gap-1.5">
                    {ROLE_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewRoleColor(c)}
                        className="w-6 h-6 rounded-full ring-offset-1 transition-shadow"
                        style={{
                          backgroundColor: c,
                          boxShadow: newRoleColor === c ? `0 0 0 2px white, 0 0 0 4px ${c}` : undefined,
                        }}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!newRoleName.trim() || createRoleMut.isPending}
                  onClick={() => createRoleMut.mutate()}
                  className="btn-primary text-xs py-1.5 flex items-center gap-1"
                >
                  <Check size={13} />
                  {createRoleMut.isPending ? 'Creating…' : 'Create & Select'}
                </button>
              </div>
            )}

            <select {...register('custom_role_id')} className="input">
              <option value="">— None (base role only) —</option>
              {customRoles.map(cr => (
                <option key={cr.id} value={cr.id}>{cr.name}</option>
              ))}
            </select>
            <p className="text-xs text-slate-400 mt-1">Grants extra permissions on top of their base role.</p>
          </div>
          <div className="flex gap-2 pt-2">
            <button type="submit" disabled={createMut.isPending || updateMut.isPending} className="btn-primary flex-1 justify-center">
              {editing ? 'Save Changes' : 'Add Employee'}
            </button>
            <button type="button" onClick={() => { setShowAdd(false); setEditing(null) }} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
