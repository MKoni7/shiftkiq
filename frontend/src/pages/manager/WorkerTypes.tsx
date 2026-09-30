import { useState, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Tag } from 'lucide-react'
import { workerTypesApi } from '../../api/workerTypes'
import { PageLoader } from '../../components/common/LoadingSpinner'
import Modal from '../../components/common/Modal'
import toast from 'react-hot-toast'
import { useForm } from 'react-hook-form'
import type { WorkerType } from '../../types'

interface WTForm {
  name: string
  color: string
  description: string
  required_skills: string
}

const PRESET_COLORS = ['#6366f1', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6']

export default function WorkerTypes() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState<WorkerType | null>(null)
  const { register, handleSubmit, reset, setValue } = useForm<WTForm>()

  // Inline quick-add state
  const [quickName, setQuickName] = useState('')
  const [quickColor, setQuickColor] = useState(PRESET_COLORS[0])
  const nameRef = useRef<HTMLInputElement>(null)

  const { data: workerTypes = [], isLoading } = useQuery({ queryKey: ['worker-types'], queryFn: workerTypesApi.list })

  const createMut = useMutation({
    mutationFn: (payload: { name: string; color: string; description?: string; required_skills?: string[] }) =>
      workerTypesApi.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['worker-types'] })
      toast.success('Worker type created')
      setQuickName('')
      setQuickColor(PRESET_COLORS[Math.floor(Math.random() * PRESET_COLORS.length)])
      nameRef.current?.focus()
    },
    onError: () => toast.error('Failed'),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, d }: { id: string; d: WTForm }) =>
      workerTypesApi.update(id, { ...d, required_skills: d.required_skills.split(',').map((s) => s.trim()).filter(Boolean) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['worker-types'] }); toast.success('Updated'); setEditing(null) },
  })

  const deleteMut = useMutation({
    mutationFn: workerTypesApi.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['worker-types'] }); toast.success('Deleted') },
    onError: () => toast.error('Cannot delete — workers are assigned to this type'),
  })

  const openEdit = (wt: WorkerType) => {
    setEditing(wt)
    setValue('name', wt.name)
    setValue('color', wt.color)
    setValue('description', wt.description ?? '')
    setValue('required_skills', (wt.required_skills ?? []).join(', '))
  }

  const quickAdd = () => {
    const name = quickName.trim()
    if (!name) return
    createMut.mutate({ name, color: quickColor })
  }

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">Define the types of workers in your organisation. Shifts require specific types.</p>

      {/* Inline quick-add bar */}
      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-1.5 mb-3">
          {PRESET_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setQuickColor(c)}
              className={`w-7 h-7 rounded-full border-2 transition-transform ${quickColor === c ? 'border-slate-800 scale-110' : 'border-transparent hover:scale-105'}`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <div className="flex items-center gap-3">
          <input
            ref={nameRef}
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); quickAdd() } }}
            className="input flex-1 min-w-0"
            placeholder="Type a name and press Enter — e.g. Barista, Cashier"
          />
          <button
            onClick={quickAdd}
            disabled={!quickName.trim() || createMut.isPending}
            className="btn-primary shrink-0"
          >
            <Plus size={16} /> Add
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {workerTypes.length === 0 && (
          <div className="card p-8 text-center col-span-2">
            <Tag size={32} className="text-slate-300 mx-auto mb-2" />
            <p className="text-slate-500 text-sm">No worker types yet. Type a name above and hit Enter.</p>
          </div>
        )}
        {workerTypes.map((wt: WorkerType) => (
          <div key={wt.id} className="card p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg shrink-0 flex items-center justify-center text-white font-bold text-sm"
                style={{ backgroundColor: wt.color }}>
                {wt.name.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-slate-900">{wt.name}</p>
                {wt.description && <p className="text-sm text-slate-500 mt-0.5">{wt.description}</p>}
                {wt.required_skills?.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {wt.required_skills.map((s) => (
                      <span key={s} className="text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">{s}</span>
                    ))}
                  </div>
                )}
                <p className="text-xs text-slate-400 mt-2">{wt.worker_count} worker{wt.worker_count !== 1 ? 's' : ''}</p>
              </div>
              <div className="flex gap-1">
                <button onClick={() => openEdit(wt)} className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg">
                  <Pencil size={14} />
                </button>
                <button onClick={() => deleteMut.mutate(wt.id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Edit modal — only for updating details */}
      <Modal isOpen={!!editing} onClose={() => setEditing(null)} title="Edit Worker Type">
        <form
          onSubmit={handleSubmit((d) => editing && updateMut.mutate({ id: editing.id, d }))}
          className="space-y-3"
        >
          <div>
            <label className="label">Name</label>
            <input {...register('name', { required: true })} className="input" placeholder="e.g. Barista, Supervisor" />
          </div>
          <div>
            <label className="label">Badge colour</label>
            <input {...register('color')} type="color" className="h-9 w-14 rounded border border-slate-300 cursor-pointer" />
          </div>
          <div>
            <label className="label">Description (optional)</label>
            <input {...register('description')} className="input" placeholder="Brief description" />
          </div>
          <div>
            <label className="label">Required skills / certifications</label>
            <input {...register('required_skills')} className="input" placeholder="Food Handler, CPR, … (comma separated)" />
          </div>
          <div className="flex gap-2 pt-2">
            <button type="submit" className="btn-primary flex-1 justify-center">Save</button>
            <button type="button" onClick={() => setEditing(null)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
