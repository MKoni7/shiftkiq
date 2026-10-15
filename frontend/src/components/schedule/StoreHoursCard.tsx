import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock, Save } from 'lucide-react'
import { rulesApi, type SchedulingSettings, type StoreHours } from '../../api/schedule'
import { DAY_NAMES, TIME_OPTIONS, formatTimeOption, getApiError } from '../../lib/utils'
import { Callout } from '../../ui'
import { showToast } from '../../lib/toast'

interface Row {
  closed: boolean
  open: string
  close: string
}

function toRows(hours: StoreHours | undefined): Row[] {
  return DAY_NAMES.map((_, d) => {
    const h = hours?.[String(d)]
    return { closed: !!h?.closed, open: h?.open ?? '', close: h?.close ?? '' }
  })
}

/** Opening and closing time for each weekday. Shift templates are checked against these for gaps. */
export default function StoreHoursCard({ hours }: { hours: StoreHours | undefined }) {
  const qc = useQueryClient()
  const [rows, setRows] = useState<Row[]>(() => toRows(hours))
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { setRows(toRows(hours)) }, [hours])

  const dirty = JSON.stringify(rows) !== JSON.stringify(toRows(hours))
  const anySet = rows.some((r) => r.closed || (r.open && r.close))

  const saveMut = useMutation({
    mutationFn: (store_hours: StoreHours) => rulesApi.updateSettings({ store_hours }),
    onSuccess: (data) => {
      qc.setQueryData<SchedulingSettings>(['scheduling-settings'], data)
      setError(null)
      showToast('Store hours saved')
    },
    onError: (e) => setError(getApiError(e, "Couldn't save store hours")),
  })

  const update = (day: number, patch: Partial<Row>) =>
    setRows((prev) => prev.map((r, i) => (i === day ? { ...r, ...patch } : r)))

  const save = () => {
    const payload: StoreHours = {}
    for (const [d, r] of rows.entries()) {
      if (r.closed) { payload[String(d)] = { closed: true, open: null, close: null }; continue }
      if (!r.open && !r.close) { payload[String(d)] = null; continue }
      if (!r.open || !r.close) { setError(`${DAY_NAMES[d]}: pick both an opening and a closing time, or mark it closed.`); return }
      if (r.open === r.close) { setError(`${DAY_NAMES[d]}: opening and closing times can't be the same.`); return }
      payload[String(d)] = { closed: false, open: r.open, close: r.close }
    }
    setError(null)
    saveMut.mutate(payload)
  }

  return (
    <section className="card p-4 space-y-3" aria-labelledby="store-hours-title">
      <div className="flex items-start gap-3">
        <Clock size={18} className="text-ink-subtle mt-0.5 shrink-0" aria-hidden />
        <div className="flex-1">
          <h2 id="store-hours-title" className="text-card-title text-ink">Store hours</h2>
          <p className="text-small text-ink-muted">
            When you're open each day. You'll get a warning if part of those hours has no shift template.
            A closing time earlier than the opening time means you close after midnight.
          </p>
        </div>
      </div>

      {!anySet && (
        <Callout tone="info" title="Store hours aren't set yet">
          Add them below so Shiftkiq can check that every open hour has a shift.
        </Callout>
      )}

      <div className="divide-y divide-border">
        {rows.map((r, d) => (
          <div key={d} className="grid grid-cols-[6.5rem_1fr] sm:grid-cols-[8rem_1fr_1fr_auto] items-center gap-2 py-2">
            <span className="text-body font-medium text-ink">{DAY_NAMES[d]}</span>
            <label className="sm:order-last flex items-center gap-2 text-small text-ink-muted justify-self-end sm:justify-self-auto">
              <input type="checkbox" checked={r.closed} onChange={(e) => update(d, { closed: e.target.checked })} className="accent-primary" />
              Closed
            </label>
            <select
              aria-label={`${DAY_NAMES[d]} opening time`}
              value={r.open}
              disabled={r.closed}
              onChange={(e) => update(d, { open: e.target.value })}
              className="input disabled:opacity-50"
            >
              <option value="">Opens…</option>
              {TIME_OPTIONS.map((t) => <option key={t} value={t}>{formatTimeOption(t)}</option>)}
            </select>
            <select
              aria-label={`${DAY_NAMES[d]} closing time`}
              value={r.close}
              disabled={r.closed}
              onChange={(e) => update(d, { close: e.target.value })}
              className="input disabled:opacity-50"
            >
              <option value="">Closes…</option>
              {TIME_OPTIONS.map((t) => <option key={t} value={t}>{formatTimeOption(t)}</option>)}
            </select>
          </div>
        ))}
      </div>

      {error && <Callout tone="danger" title="Store hours weren't saved">{error}</Callout>}

      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={!dirty || saveMut.isPending} className="btn-secondary">
          <Save size={16} /> {saveMut.isPending ? 'Saving…' : 'Save store hours'}
        </button>
      </div>
    </section>
  )
}
