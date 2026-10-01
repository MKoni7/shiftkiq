import { useId, type FormEvent } from 'react'
import { AlertTriangle, ArrowRight, Check, Sparkles } from 'lucide-react'
import { cn } from '../lib/cn'
import { Button } from './Button'
import { Input } from './Field'

/** Mirrors AssistantChange in frontend/src/api/schedule.ts. */
export interface AssistantChange {
  shift_id: string
  day: string
  time: string
  title: string
  from: string | null
  to: string | null
}

export interface AssistantPreview {
  understood: string
  changes: AssistantChange[]
  problems: string[]
}

export interface AssistantPanelProps {
  value: string
  onChange: (value: string) => void
  /** assistantApi.preview(weekStart, value) */
  onPreview: () => void
  /** assistantApi.apply(...) — then show a Toast with Undo. */
  onApply: () => void
  onCancel: () => void
  preview?: AssistantPreview | null
  /** From assistantApi.status(). */
  examples?: string[]
  aiEnabled?: boolean
  previewing?: boolean
  applying?: boolean
  /** One-line bar (schedule screen) instead of the full panel. */
  compact?: boolean
  className?: string
}

/**
 * "Ask to change": plain-words request → exact list of shift changes → nothing happens until Apply.
 * Never apply on Enter; always preview first.
 */
export function AssistantPanel({
  value, onChange, onPreview, onApply, onCancel, preview, examples = [], aiEnabled = true,
  previewing, applying, compact, className,
}: AssistantPanelProps) {
  const id = useId()
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.trim().length >= 3) onPreview()
  }
  return (
    <section className={cn('rounded-lg border border-border bg-surface shadow-sm', className)}>
      {!compact && (
        <header className="flex items-center gap-2 px-4 pt-3 text-body font-semibold">
          <Sparkles size={16} className="text-primary" aria-hidden />
          Ask Shiftkiq to change something
          {!aiEnabled && <span className="text-caption font-normal text-ink-subtle">(basic mode)</span>}
        </header>
      )}
      <form onSubmit={submit} className={cn('flex items-center gap-2 px-4', compact ? 'py-3' : 'pb-3 pt-2')}>
        {compact && <Sparkles size={18} className="shrink-0 text-primary" aria-hidden />}
        <label htmlFor={id} className="sr-only-label">Ask to change the schedule</label>
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder='e.g. "Give Sarah Friday off and keep the grill covered"'
          className={cn(compact && 'border-transparent bg-transparent')}
        />
        <Button type="submit" variant={compact ? 'secondary' : 'primary'} size={compact ? 'sm' : 'md'} loading={previewing} disabled={value.trim().length < 3}>
          {previewing ? 'Thinking…' : 'Preview'}
        </Button>
      </form>
      {!preview && !compact && examples.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-4 pb-4">
          {examples.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => onChange(ex)}
              className="h-7 rounded-full border border-border-strong bg-surface px-2.5 text-caption text-ink-muted hover:border-primary hover:bg-primary-soft hover:text-primary-soft-ink"
            >
              {ex}
            </button>
          ))}
        </div>
      )}
      {preview && (
        <div className="border-t border-border">
          <p className="m-0 bg-surface-subtle px-4 py-3 text-body">
            <span className="text-ink-subtle">Understood:</span> {preview.understood}
          </p>
          {preview.changes.length === 0 && <p className="m-0 border-t border-border px-4 py-3 text-ink-muted">No shifts would change.</p>}
          {preview.changes.map((c) => (
            <div key={c.shift_id} className="grid grid-cols-[112px_1fr_auto] items-center gap-3 border-t border-border px-4 py-2.5 text-body">
              <span className="font-medium tabular">{c.day} {c.time}</span>
              <span className="text-ink-muted">{c.title}</span>
              <span className="inline-flex items-center gap-1.5">
                <span className={c.from ? 'text-ink-subtle line-through' : 'italic text-ink-subtle'}>{c.from ?? 'open'}</span>
                <ArrowRight size={14} className="text-ink-subtle" aria-hidden />
                <span className={c.to ? 'font-medium text-success' : 'italic text-warning'}>{c.to ?? 'left open'}</span>
              </span>
            </div>
          ))}
          {preview.problems.map((p) => (
            <p key={p} className="m-0 flex gap-1.5 border-t border-border bg-warning-soft px-4 py-2 text-small text-warning">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden /> {p}
            </p>
          ))}
          {preview.changes.length > 0 && (
            <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
              <small className="mr-auto text-small text-ink-subtle">Nothing changes until you apply.</small>
              <Button variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
              <Button size="sm" icon={Check} loading={applying} onClick={onApply}>
                {applying ? 'Applying…' : `Apply ${preview.changes.length} change${preview.changes.length === 1 ? '' : 's'}`}
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
