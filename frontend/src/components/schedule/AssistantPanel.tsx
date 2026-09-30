import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Check, MessageSquareText, Sparkles, X, AlertTriangle } from 'lucide-react'
import toast from 'react-hot-toast'
import { assistantApi, errorMessage } from '../../api/schedule'
import type { AssistantPreview } from '../../api/schedule'

/** Type a change in plain words, see exactly what will change, then apply. */
export default function AssistantPanel({ weekStart, onClose }: { weekStart: string; onClose: () => void }) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [preview, setPreview] = useState<AssistantPreview | null>(null)
  const { data: status } = useQuery({ queryKey: ['assistant-status'], queryFn: assistantApi.status })

  const previewMut = useMutation({
    mutationFn: () => assistantApi.preview(weekStart, text),
    onSuccess: setPreview,
    onError: (e) => { setPreview(null); toast.error(errorMessage(e, 'Could not understand that')) },
  })

  const applyMut = useMutation({
    mutationFn: () => assistantApi.apply(weekStart, preview!.understood, preview!.operations),
    onSuccess: (r) => {
      toast.success(`${r.applied} shift${r.applied === 1 ? '' : 's'} updated`)
      qc.invalidateQueries({ queryKey: ['shifts'] })
      qc.invalidateQueries({ queryKey: ['compliance'] })
      setPreview(null)
      setText('')
    },
    onError: (e) => toast.error(errorMessage(e, 'Could not apply changes')),
  })

  return (
    <div className="card p-4 border-violet-200 bg-violet-50/40 space-y-3">
      <div className="flex items-center gap-2">
        <MessageSquareText size={16} className="text-violet-600" />
        <h2 className="text-sm font-semibold text-slate-800">Change the schedule in plain words</h2>
        {status && !status.ai_enabled && (
          <span className="text-[11px] text-slate-500">(basic mode — add an AI key on the server for full requests)</span>
        )}
        <button onClick={onClose} className="ml-auto text-slate-400 hover:text-slate-600"><X size={14} /></button>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => { e.preventDefault(); if (text.trim().length >= 3) previewMut.mutate() }}
      >
        <input
          className="input flex-1"
          placeholder="e.g. Give Sarah Friday off and keep the grill covered"
          value={text}
          onChange={(e) => { setText(e.target.value); setPreview(null) }}
          autoFocus
        />
        <button className="btn-primary" disabled={previewMut.isPending || text.trim().length < 3}>
          <Sparkles size={14} /> {previewMut.isPending ? 'Thinking…' : 'Preview'}
        </button>
      </form>

      {!preview && status?.examples && (
        <div className="flex flex-wrap gap-1.5">
          {status.examples.map((ex) => (
            <button key={ex} type="button" onClick={() => setText(ex)}
              className="text-xs px-2 py-1 rounded-full border border-violet-200 bg-white text-violet-700 hover:bg-violet-50">
              {ex}
            </button>
          ))}
        </div>
      )}

      {preview && (
        <div className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100">
          <p className="px-3 py-2 text-sm text-slate-700"><span className="text-slate-400">Understood:</span> {preview.understood}</p>
          {preview.changes.length === 0 ? (
            <p className="px-3 py-2 text-sm text-slate-500">No shifts would change.</p>
          ) : (
            preview.changes.map((c) => (
              <div key={c.shift_id} className="px-3 py-2 text-sm flex items-center gap-2 flex-wrap">
                <span className="font-medium text-slate-700 w-28">{c.day} {c.time}</span>
                <span className="text-slate-500">{c.title}</span>
                <span className="ml-auto flex items-center gap-1.5">
                  <span className={c.from ? 'text-slate-600 line-through' : 'text-slate-400 italic'}>{c.from ?? 'open'}</span>
                  <ArrowRight size={12} className="text-slate-400" />
                  <span className={c.to ? 'text-green-700 font-medium' : 'text-amber-600 italic'}>{c.to ?? 'left open'}</span>
                </span>
              </div>
            ))
          )}
          {preview.problems.map((p, i) => (
            <p key={i} className="px-3 py-2 text-xs text-amber-700 flex gap-1.5"><AlertTriangle size={12} className="mt-0.5 shrink-0" /> {p}</p>
          ))}
          {preview.changes.length > 0 && (
            <div className="px-3 py-2 flex justify-end gap-2">
              <button className="btn-secondary text-sm" onClick={() => setPreview(null)}>Cancel</button>
              <button className="btn-primary text-sm" disabled={applyMut.isPending} onClick={() => applyMut.mutate()}>
                <Check size={14} /> {applyMut.isPending ? 'Applying…' : `Apply ${preview.changes.length} change${preview.changes.length === 1 ? '' : 's'}`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
