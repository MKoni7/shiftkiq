import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ShieldAlert, ShieldCheck } from 'lucide-react'
import { rulesApi } from '../../api/schedule'
import Modal from '../common/Modal'

/** "Ontario rules ✓" badge for the week; click for details. */
export default function ComplianceBadge({ weekStart }: { weekStart: string }) {
  const [open, setOpen] = useState(false)
  const { data } = useQuery({
    queryKey: ['compliance', weekStart],
    queryFn: () => rulesApi.compliance(weekStart),
    refetchInterval: 30000,
  })
  if (!data) return null
  const issues = data.violations.length
  const notes = data.warnings.length + data.overtime.length
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`text-xs flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-medium ${
          issues ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-700'
        }`}
        title="Ontario Employment Standards check"
      >
        {issues ? <ShieldAlert size={13} /> : <ShieldCheck size={13} />}
        {issues ? `${issues} rule issue${issues === 1 ? '' : 's'}` : 'Labour rules OK'}
        {!issues && notes > 0 && <span className="text-amber-600">· {notes} note{notes === 1 ? '' : 's'}</span>}
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title="Ontario labour rules — this week" size="lg">
        <div className="space-y-4 text-sm">
          {issues === 0 && notes === 0 && <p className="text-green-700">Everything assigned this week follows the rules.</p>}
          {issues > 0 && (
            <div>
              <p className="font-medium text-red-700 mb-1">Must fix</p>
              <ul className="space-y-1">{data.violations.map((v, i) => <li key={i} className="text-red-700">• {v.message}</li>)}</ul>
            </div>
          )}
          {data.overtime.length > 0 && (
            <div>
              <p className="font-medium text-slate-700 mb-1">Overtime</p>
              <ul className="space-y-1">{data.overtime.map((o, i) => <li key={i} className="text-slate-600">• {o.message}</li>)}</ul>
            </div>
          )}
          {data.warnings.length > 0 && (
            <div>
              <p className="font-medium text-slate-700 mb-1">Good to know</p>
              <ul className="space-y-1">{data.warnings.map((w, i) => <li key={i} className="text-slate-600">• {w.message}</li>)}</ul>
            </div>
          )}
          <p className="text-xs text-slate-400">
            Checks: 8h rest between shifts, 11h off each day, 48h weekly limit, one day off a week, overtime after 44h,
            30-min meal break after 5h, 3-hour rule, minimum wage (${data.minimum_wage.toFixed(2)}/h). Guidance only — not legal advice.
          </p>
        </div>
      </Modal>
    </>
  )
}
