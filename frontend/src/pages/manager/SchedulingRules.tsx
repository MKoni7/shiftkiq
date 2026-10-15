import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRight, CalendarClock, Scale, Save, TrendingUp } from 'lucide-react'
import { rulesApi, errorMessage } from '../../api/schedule'
import type { SchedulingSettings } from '../../api/schedule'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { showErrorToast, showToast } from '../../lib/toast'

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-3 py-2 cursor-pointer">
      <input type="checkbox" className="mt-1 w-4 h-4 accent-brand-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-medium text-slate-800">{label}</span>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  )
}

export default function SchedulingRules() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['scheduling-settings'], queryFn: rulesApi.getSettings })
  const [form, setForm] = useState<SchedulingSettings | null>(null)
  useEffect(() => { if (data) setForm(data) }, [data])

  const save = useMutation({
    mutationFn: () => rulesApi.updateSettings({
      swap_rules: form!.swap_rules,
      availability_rules: form!.availability_rules,
      // 0 clears the budget
      weekly_hours_budget: form!.weekly_hours_budget ?? 0,
      labour_rules: {
        enforce: form!.labour_rules.enforce,
        excess_hours_agreement: form!.labour_rules.excess_hours_agreement,
      },
    }),
    onSuccess: (d) => { qc.setQueryData(['scheduling-settings'], d); showToast('Rules saved') },
    onError: (e) => showErrorToast(errorMessage(e, 'Could not save')),
  })

  if (isLoading || !form) return <PageLoader />
  const swap = form.swap_rules
  const avail = form.availability_rules
  const lr = form.labour_rules
  const setSwap = (patch: Partial<typeof swap>) => setForm({ ...form, swap_rules: { ...swap, ...patch } })
  const setAvail = (patch: Partial<typeof avail>) => setForm({ ...form, availability_rules: { ...avail, ...patch } })
  const setLr = (patch: Record<string, boolean>) => setForm({ ...form, labour_rules: { ...lr, ...patch } })

  return (
    <div className="space-y-6 max-w-2xl">
      <section className="card p-5">
        <h2 className="font-semibold text-slate-800 flex items-center gap-2 mb-2"><ArrowLeftRight size={16} /> Shift swaps</h2>
        <Toggle checked={swap.notify_only_eligible} onChange={(v) => setSwap({ notify_only_eligible: v })}
          label="Only notify people who can actually take the shift"
          hint="Right role, free at that time, and it wouldn't break a labour rule." />
        <Toggle checked={swap.auto_approve} onChange={(v) => setSwap({ auto_approve: v })}
          label="Approve swaps automatically when every rule passes"
          hint="You'll get a heads-up instead of an approval request." />
        {swap.auto_approve && (
          <div className="pl-7 space-y-2">
            <Toggle checked={swap.auto_approve_no_overtime} onChange={(v) => setSwap({ auto_approve_no_overtime: v })}
              label="…but ask me if it would put someone into overtime" />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              …and ask me if the shift starts in less than
              <input type="number" min={0} max={168} className="input w-20" value={swap.auto_approve_min_hours_notice}
                onChange={(e) => setSwap({ auto_approve_min_hours_notice: Number(e.target.value) })} />
              hours
            </label>
          </div>
        )}
      </section>

      <section className="card p-5">
        <h2 className="mb-2 flex items-center gap-2 text-card-title text-ink"><TrendingUp size={16} aria-hidden /> Labour budget</h2>
        <label className="flex flex-wrap items-center gap-2 py-2 text-body text-ink">
          Plan for about
          <input
            type="number" min={0} max={10000} step={5} className="input w-24" aria-label="Weekly hours budget"
            value={form.weekly_hours_budget ?? ''} placeholder="None"
            onChange={(e) => setForm({ ...form, weekly_hours_budget: e.target.value === '' ? null : Number(e.target.value) })}
          />
          scheduled hours a week
        </label>
        <p className="m-0 text-small text-ink-muted">Today compares each week's scheduled hours with this. Leave it empty if you don't budget hours.</p>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-slate-800 flex items-center gap-2 mb-2"><CalendarClock size={16} /> Availability</h2>
        <label className="flex items-center gap-2 text-sm text-slate-700 py-2">
          Staff availability changes apply after
          <select className="input w-28" value={avail.lock_days} onChange={(e) => setAvail({ lock_days: Number(e.target.value) })}>
            {[7, 14, 21, 28].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-700 py-2">
          Remind staff to update their availability
          <select className="input w-28" value={avail.reminder_days_before_end} onChange={(e) => setAvail({ reminder_days_before_end: Number(e.target.value) })}>
            {[7, 14, 21].map((d) => <option key={d} value={d}>{d} days</option>)}
          </select>
          before it runs out
        </label>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-slate-800 flex items-center gap-2 mb-2"><Scale size={16} /> Ontario labour rules</h2>
        <Toggle checked={Boolean(lr.enforce)} onChange={(v) => setLr({ enforce: v })}
          label="Never let the scheduler break these rules"
          hint="8h rest between shifts · 11h off each day · 48h weekly limit · one day off a week" />
        <Toggle checked={Boolean(lr.excess_hours_agreement)} onChange={(v) => setLr({ excess_hours_agreement: v })}
          label="We have written agreements for more than 48 hours a week"
          hint="Only turn on if staff have signed excess-hours agreements." />
        <p className="text-xs text-slate-500 mt-2">
          Always checked and shown as warnings: overtime after {String(lr.overtime_threshold_hours)}h/week,
          30-minute meal break after 5h, the 3-hour rule, and minimum wage (${form.minimum_wage_today.toFixed(2)}/h today).
          Guidance only — not legal advice.
        </p>
      </section>

      <div className="flex justify-end">
        <button className="btn-primary" onClick={() => save.mutate()} disabled={save.isPending}>
          <Save size={15} /> {save.isPending ? 'Saving…' : 'Save rules'}
        </button>
      </div>
    </div>
  )
}
