import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Shield, Plus, Pencil, Trash2, ShieldCheck, ShieldAlert, GripVertical, ArrowUp, ArrowDown } from 'lucide-react'
import { useAuthStore } from '../../store/authStore'
import { rolesApi, type CustomRolePayload } from '../../api/roles'
import type { CustomRole } from '../../types'
import { getApiError } from '../../lib/utils'

// ── Permission label map ────────────────────────────────────────────────────

const PERMS: { key: keyof CustomRolePayload; label: string; description: string }[] = [
  { key: 'can_manage_schedule', label: 'Manage Schedule', description: 'Create, edit and publish shifts & schedules' },
  { key: 'can_manage_employees', label: 'Manage Employees', description: 'Add, edit and deactivate team members' },
  { key: 'can_approve_requests', label: 'Approve Requests', description: 'Approve time-off and shift swap requests' },
  { key: 'can_view_reports', label: 'View Reports', description: 'Access activity logs and audit reports' },
  { key: 'can_manage_settings', label: 'Manage Settings', description: 'Edit worker types, templates, holidays and news' },
  { key: 'can_manage_billing', label: 'Manage Billing', description: 'View and manage subscription and billing' },
]

const PRESET_COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#06b6d4', '#64748b', '#1e293b',
]

// ── Empty form state ────────────────────────────────────────────────────────

const emptyForm = (): CustomRolePayload => ({
  name: '',
  description: '',
  color: '#6366f1',
  can_manage_schedule: false,
  can_manage_employees: false,
  can_approve_requests: false,
  can_view_reports: false,
  can_manage_settings: false,
  can_manage_billing: false,
})

// ── Main component ──────────────────────────────────────────────────────────

export default function CustomRoles() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const isOwner = user?.role === 'owner' || user?.role === 'admin'

  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<CustomRole | null>(null)
  const [form, setForm] = useState<CustomRolePayload>(emptyForm())
  const [deleteTarget, setDeleteTarget] = useState<CustomRole | null>(null)
  const [error, setError] = useState('')
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  const { data: roles = [], isLoading } = useQuery({
    queryKey: ['custom-roles'],
    queryFn: rolesApi.list,
  })

  const createMutation = useMutation({
    mutationFn: rolesApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['custom-roles'] }); closeModal() },
    onError: (e: unknown) => setError(getApiError(e, 'Failed to create role')),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CustomRolePayload> }) =>
      rolesApi.update(id, payload),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['custom-roles'] }); closeModal() },
    onError: (e: unknown) => setError(getApiError(e, 'Failed to update role')),
  })

  const reorderMutation = useMutation({
    mutationFn: rolesApi.reorder,
    onSuccess: (ordered) => {
      qc.setQueryData(['custom-roles'], ordered)
      qc.invalidateQueries({ queryKey: ['users'] })
    },
    onError: () => {
      qc.invalidateQueries({ queryKey: ['custom-roles'] })
      setError('Could not save the new order. Try again.')
    },
  })

  /** Move one role to another's position and save the whole order (highest privilege first). */
  function moveRole(id: string, toIndex: number) {
    const from = roles.findIndex(r => r.id === id)
    if (from < 0 || toIndex < 0 || toIndex >= roles.length || from === toIndex) return
    const next = [...roles]
    next.splice(toIndex, 0, next.splice(from, 1)[0]!)
    setError('')
    qc.setQueryData(['custom-roles'], next.map((r, i) => ({ ...r, rank: i + 1 })))
    reorderMutation.mutate(next.map(r => r.id))
  }

  const deleteMutation = useMutation({
    mutationFn: rolesApi.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['custom-roles'] })
      qc.invalidateQueries({ queryKey: ['users'] })
      setDeleteTarget(null)
    },
  })

  function openCreate() {
    setEditing(null)
    setForm(emptyForm())
    setError('')
    setShowModal(true)
  }

  function openEdit(role: CustomRole) {
    setEditing(role)
    setForm({
      name: role.name,
      description: role.description ?? '',
      color: role.color,
      can_manage_schedule: role.can_manage_schedule,
      can_manage_employees: role.can_manage_employees,
      can_approve_requests: role.can_approve_requests,
      can_view_reports: role.can_view_reports,
      can_manage_settings: role.can_manage_settings,
      can_manage_billing: role.can_manage_billing,
    })
    setError('')
    setShowModal(true)
  }

  function closeModal() {
    setShowModal(false)
    setEditing(null)
    setForm(emptyForm())
    setError('')
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Name is required'); return }
    if (editing) {
      updateMutation.mutate({ id: editing.id, payload: form })
    } else {
      createMutation.mutate(form)
    }
  }

  function togglePerm(key: keyof CustomRolePayload) {
    setForm(f => ({ ...f, [key]: !f[key] }))
  }

  const activePermCount = (role: CustomRole) =>
    PERMS.filter(p => role[p.key as keyof CustomRole]).length

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="p-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-indigo-600" />
            Privilege Levels
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            Define custom roles with specific permissions for your team.
            Assign them to any team member to grant additional capabilities.
          </p>
        </div>
        {isOwner && (
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Role
          </button>
        )}
      </div>

      {!isOwner && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-6 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-amber-700">
            Only account owners can create and edit privilege levels. You can view existing roles here.
          </p>
        </div>
      )}

      {error && !showModal && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2 mb-4">{error}</div>
      )}
      {isOwner && roles.length > 1 && (
        <p className="text-sm text-gray-500 mb-3">
          Highest privilege first. Drag a level by its handle, or use the arrows, to change the order.
          The order is used to sort people on the schedule.
        </p>
      )}

      {/* Role list */}
      {isLoading ? (
        <div className="text-center py-12 text-gray-400">Loading...</div>
      ) : roles.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <Shield className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No custom roles yet</p>
          {isOwner && (
            <p className="text-sm mt-1">
              Create your first privilege level to define custom access for team members.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {roles.map((role, index) => (
            <div
              key={role.id}
              onDragOver={isOwner && dragId ? (e) => { e.preventDefault(); setOverId(role.id) } : undefined}
              onDrop={isOwner && dragId ? (e) => { e.preventDefault(); moveRole(dragId, index); setDragId(null); setOverId(null) } : undefined}
              className={`bg-white border rounded-xl p-5 flex items-start gap-4 ${
                dragId === role.id ? 'opacity-50' : ''
              } ${overId === role.id && dragId !== role.id ? 'border-indigo-500' : 'border-gray-200'}`}
            >
              {isOwner && (
                <div className="flex flex-col items-center flex-shrink-0 -ml-2">
                  <span
                    draggable
                    onDragStart={(e) => { setDragId(role.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', role.id) }}
                    onDragEnd={() => { setDragId(null); setOverId(null) }}
                    className="p-1 text-gray-400 hover:text-gray-600 cursor-grab active:cursor-grabbing"
                    title="Drag to reorder"
                    aria-hidden
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>
                  <button
                    type="button"
                    onClick={() => moveRole(role.id, index - 1)}
                    disabled={index === 0}
                    aria-label={`Move ${role.name} up`}
                    className="p-0.5 text-gray-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-gray-400"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveRole(role.id, index + 1)}
                    disabled={index === roles.length - 1}
                    aria-label={`Move ${role.name} down`}
                    className="p-0.5 text-gray-400 hover:text-indigo-600 disabled:opacity-30 disabled:hover:text-gray-400"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {/* Color swatch */}
              <div
                className="w-10 h-10 rounded-lg flex-shrink-0 flex items-center justify-center"
                style={{ backgroundColor: role.color + '20' }}
              >
                <ShieldCheck className="w-5 h-5" style={{ color: role.color }} />
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="font-semibold text-gray-900 px-2 py-0.5 rounded-full text-sm"
                    style={{ backgroundColor: role.color + '18', color: role.color }}
                  >
                    {role.name}
                  </span>
                  <span className="text-xs text-gray-400">
                    {activePermCount(role)} of {PERMS.length} permissions
                  </span>
                </div>

                {role.description && (
                  <p className="text-sm text-gray-500 mt-1">{role.description}</p>
                )}

                {/* Permission chips */}
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {PERMS.map(p => {
                    const active = role[p.key as keyof CustomRole] as boolean
                    return (
                      <span
                        key={p.key}
                        className={`text-xs px-2 py-0.5 rounded-full border ${
                          active
                            ? 'bg-green-50 border-green-200 text-green-700'
                            : 'bg-gray-50 border-gray-200 text-gray-400'
                        }`}
                      >
                        {active ? '✓ ' : ''}{p.label}
                      </span>
                    )
                  })}
                </div>
              </div>

              {/* Actions */}
              {isOwner && (
                <div className="flex gap-1 flex-shrink-0">
                  <button
                    onClick={() => openEdit(role)}
                    className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                    title="Edit"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setDeleteTarget(role)}
                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900">
                {editing ? 'Edit Privilege Level' : 'New Privilege Level'}
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-3 py-2">
                  {error}
                </div>
              )}

              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name <span className="text-red-500">*</span>
                </label>
                <input
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="e.g. Supervisor, Lead, Assistant Manager"
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <input
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Optional description"
                  value={form.description ?? ''}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                />
              </div>

              {/* Color */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Color</label>
                <div className="flex flex-wrap gap-2">
                  {PRESET_COLORS.map(c => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm(f => ({ ...f, color: c }))}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        form.color === c ? 'scale-110 border-gray-600' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={form.color}
                    onChange={e => setForm(f => ({ ...f, color: e.target.value }))}
                    className="w-7 h-7 rounded-full border cursor-pointer"
                    title="Custom color"
                  />
                </div>
              </div>

              {/* Permissions */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">Permissions</label>
                <div className="space-y-3">
                  {PERMS.map(p => {
                    const active = !!form[p.key]
                    return (
                      <button
                        key={p.key}
                        type="button"
                        onClick={() => togglePerm(p.key)}
                        className={`w-full flex items-start gap-3 p-3 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-indigo-50 border-indigo-300'
                            : 'bg-gray-50 border-gray-200 hover:border-gray-300'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded border flex items-center justify-center mt-0.5 flex-shrink-0 transition-colors ${
                            active ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 bg-white'
                          }`}
                        >
                          {active && <span className="text-white text-xs font-bold">✓</span>}
                        </div>
                        <div>
                          <p className={`text-sm font-medium ${active ? 'text-indigo-800' : 'text-gray-700'}`}>
                            {p.label}
                          </p>
                          <p className="text-xs text-gray-500 mt-0.5">{p.description}</p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="px-4 py-2 text-sm bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                >
                  {editing ? 'Save Changes' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Delete Role</h2>
            <p className="text-sm text-gray-600 mb-1">
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
            </p>
            <p className="text-sm text-amber-600 bg-amber-50 rounded-lg px-3 py-2 mb-5">
              Any team members assigned this role will have it removed automatically.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
