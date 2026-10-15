import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Megaphone, Plus, Pencil, Trash2, AlertTriangle, Info,
  AlertCircle, ToggleLeft, ToggleRight,
} from 'lucide-react'
import { adminApi, type SystemAnnouncement } from '../../api/admin'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { Modal } from '../../ui'
import { useConfirm } from '../../components/common/ConfirmDialog'

const TYPE_CONFIG: Record<string, { icon: typeof Info; color: string; bg: string }> = {
  info: { icon: Info, color: 'text-blue-600', bg: 'bg-blue-50' },
  warning: { icon: AlertTriangle, color: 'text-amber-600', bg: 'bg-amber-50' },
  critical: { icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50' },
}

export default function Announcements() {
  const qc = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<SystemAnnouncement | null>(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [type, setType] = useState<string>('info')
  const [expiresAt, setExpiresAt] = useState('')

  const { data: announcements = [], isLoading } = useQuery({
    queryKey: ['admin-announcements'],
    queryFn: adminApi.listAnnouncements,
  })

  const createMut = useMutation({
    mutationFn: () => adminApi.createAnnouncement({ title, body, type, expires_at: expiresAt || undefined }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-announcements'] }); resetForm() },
  })

  const updateMut = useMutation({
    mutationFn: () =>
      adminApi.updateAnnouncement(editing!.id, {
        title, body, type,
        expires_at: expiresAt || undefined,
      }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin-announcements'] }); resetForm() },
  })

  const toggleMut = useMutation({
    mutationFn: (ann: SystemAnnouncement) =>
      adminApi.updateAnnouncement(ann.id, { is_active: !ann.is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-announcements'] }),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => adminApi.deleteAnnouncement(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-announcements'] }),
  })

  function resetForm() {
    setShowForm(false)
    setEditing(null)
    setTitle('')
    setBody('')
    setType('info')
    setExpiresAt('')
  }

  function openEdit(ann: SystemAnnouncement) {
    setEditing(ann)
    setTitle(ann.title)
    setBody(ann.body)
    setType(ann.type)
    setExpiresAt(ann.expires_at?.slice(0, 16) ?? '')
    setShowForm(true)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (editing) updateMut.mutate()
    else createMut.mutate()
  }

  if (isLoading) return <PageLoader />

  const active = announcements.filter((a) => a.is_active)
  const inactive = announcements.filter((a) => !a.is_active)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">System Announcements</h2>
          <p className="text-slate-500 text-sm mt-1">Create banners visible to all users across the platform.</p>
        </div>
        <button className="btn-primary flex items-center gap-2" onClick={() => { resetForm(); setShowForm(true) }}>
          <Plus size={18} /> New Announcement
        </button>
      </div>

      {/* Active */}
      {active.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-600 uppercase tracking-wider">Active ({active.length})</h3>
          {active.map((ann) => (
            <AnnouncementCard key={ann.id} ann={ann} onEdit={openEdit} onToggle={toggleMut.mutate} onDelete={deleteMut.mutate} />
          ))}
        </div>
      )}

      {/* Inactive */}
      {inactive.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Inactive ({inactive.length})</h3>
          {inactive.map((ann) => (
            <AnnouncementCard key={ann.id} ann={ann} onEdit={openEdit} onToggle={toggleMut.mutate} onDelete={deleteMut.mutate} />
          ))}
        </div>
      )}

      {announcements.length === 0 && (
        <div className="card p-12 text-center">
          <Megaphone size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">No announcements yet.</p>
          <p className="text-sm text-slate-400 mt-1">Create one to display a banner across all user dashboards.</p>
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal open={showForm} onClose={resetForm} title={editing ? 'Edit Announcement' : 'New Announcement'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Title</label>
            <input className="input w-full" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Scheduled Maintenance" autoFocus />
          </div>
          <div>
            <label className="label">Body</label>
            <textarea className="input w-full h-24 resize-y" value={body} onChange={(e) => setBody(e.target.value)} required placeholder="Details shown to all users..." />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label">Type</label>
              <select className="input w-full" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="label">Expires At (optional)</label>
              <input className="input w-full" type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={resetForm}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMut.isPending || updateMut.isPending}>
              {(createMut.isPending || updateMut.isPending) ? 'Saving...' : (editing ? 'Update' : 'Create')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function AnnouncementCard({
  ann, onEdit, onToggle, onDelete,
}: {
  ann: SystemAnnouncement
  onEdit: (a: SystemAnnouncement) => void
  onToggle: (a: SystemAnnouncement) => void
  onDelete: (id: string) => void
}) {
  const [askConfirm, confirmDialog] = useConfirm()
  const cfg = TYPE_CONFIG[ann.type] ?? TYPE_CONFIG.info
  const Icon = cfg.icon

  return (
    <div className={`card p-4 ${!ann.is_active ? 'opacity-60' : ''}`}>
      <div className="flex items-start gap-3">
        <div className={`flex items-center justify-center w-10 h-10 rounded-lg shrink-0 ${cfg.bg} ${cfg.color}`}>
          <Icon size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <h4 className="font-semibold text-slate-800">{ann.title}</h4>
            <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${cfg.bg} ${cfg.color}`}>
              {ann.type}
            </span>
            {!ann.is_active && (
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                Inactive
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600">{ann.body}</p>
          <p className="text-xs text-slate-400 mt-1">
            By {ann.author_name ?? 'Admin'} &bull; {new Date(ann.created_at).toLocaleDateString()}
            {ann.expires_at && <> &bull; Expires {new Date(ann.expires_at).toLocaleDateString()}</>}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onToggle(ann)}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600"
            title={ann.is_active ? 'Deactivate' : 'Activate'}
          >
            {ann.is_active ? <ToggleRight size={18} className="text-green-500" /> : <ToggleLeft size={18} />}
          </button>
          <button
            onClick={() => onEdit(ann)}
            className="p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-slate-600"
          >
            <Pencil size={16} />
          </button>
          {confirmDialog}
          <button
            onClick={() => askConfirm({ title: 'Delete this announcement?', body: 'People will stop seeing it right away.', confirmLabel: 'Delete announcement' }, () => onDelete(ann.id))}
            className="p-1.5 rounded hover:bg-red-50 text-slate-400 hover:text-red-500"
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
    </div>
  )
}
