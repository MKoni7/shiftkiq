import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Undo2 } from 'lucide-react'
import { assistantApi, errorMessage, type AssistantPreview } from '../../api/schedule'
import { AssistantPanel as AssistantPanelView, Callout } from '../../ui'
import { showToast } from '../../lib/toast'

/**
 * "Ask to change": type a change in plain words, see exactly what will change, then apply.
 * `compact`: a one-line bar until there's a preview (schedule screen); the dashboard shows the full panel.
 * After applying, a Toast offers Undo.
 */
export default function AssistantPanel({ weekStart, compact = true, onPreview, className }: {
  weekStart: string
  compact?: boolean
  /** The current preview (or null), so the schedule can show those changes as proposed. */
  onPreview?: (preview: AssistantPreview | null) => void
  className?: string
}) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [preview, setPreviewState] = useState<AssistantPreview | null>(null)
  const setPreview = (p: AssistantPreview | null) => { setPreviewState(p); onPreview?.(p) }
  const [error, setError] = useState<string | null>(null)
  const { data: status } = useQuery({ queryKey: ['assistant-status'], queryFn: assistantApi.status })

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['shifts'] })
    qc.invalidateQueries({ queryKey: ['compliance'] })
  }

  const previewMut = useMutation({
    mutationFn: () => assistantApi.preview(weekStart, text),
    onSuccess: (p) => { setError(null); setPreview(p) },
    onError: (e) => { setPreview(null); setError(errorMessage(e, "Shiftkiq couldn't understand that. Try naming the person and the day.")) },
  })

  const undoMut = useMutation({
    mutationFn: (steps: Parameters<typeof assistantApi.undo>[1]) => assistantApi.undo(weekStart, steps),
    onSuccess: (r) => {
      refresh()
      showToast(r.skipped
        ? `${r.reverted} change${r.reverted === 1 ? '' : 's'} undone, ${r.skipped} skipped because ${r.skipped === 1 ? 'it was' : 'they were'} edited since`
        : `${r.reverted} change${r.reverted === 1 ? '' : 's'} undone`, { icon: Undo2 })
    },
    onError: (e) => setError(errorMessage(e, "Couldn't undo that change")),
  })

  const applyMut = useMutation({
    mutationFn: () => assistantApi.apply(weekStart, preview!.understood, preview!.operations),
    onSuccess: (r) => {
      refresh()
      setPreview(null)
      setText('')
      setError(null)
      showToast(`${r.applied} shift${r.applied === 1 ? '' : 's'} updated`, {
        action: r.undo.length ? { label: 'Undo', onClick: () => undoMut.mutate(r.undo) } : undefined,
      })
    },
    onError: (e) => setError(errorMessage(e, "Couldn't apply those changes")),
  })

  return (
    <div className={className}>
      <AssistantPanelView
        compact={compact && !preview}
        value={text}
        onChange={(v) => { setText(v); setPreview(null); setError(null) }}
        onPreview={() => previewMut.mutate()}
        onApply={() => applyMut.mutate()}
        onCancel={() => setPreview(null)}
        preview={preview}
        examples={status?.examples}
        aiEnabled={status?.ai_enabled ?? true}
        previewing={previewMut.isPending}
        applying={applyMut.isPending}
      />
      {error && <Callout tone="danger" title="Nothing was changed" className="mt-2">{error}</Callout>}
    </div>
  )
}
