import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { rulesApi } from '../../api/schedule'
import { Modal, ComplianceBadge as ComplianceBadgeView } from '../../ui'

/** The week's labour-law report (violations, overtime, warnings). Shared so Publish can be blocked on issues. */
export function useWeekCompliance(weekStart: string) {
  return useQuery({
    queryKey: ['compliance', weekStart],
    queryFn: () => rulesApi.compliance(weekStart),
    refetchInterval: 30000,
  })
}

/** "Labour rules OK" badge for the week; click for the full report. */
export default function ComplianceBadge({ weekStart }: { weekStart: string }) {
  const [open, setOpen] = useState(false)
  const { data } = useWeekCompliance(weekStart)
  if (!data) return null
  const issues = data.violations.length
  const notes = data.warnings.length + data.overtime.length
  return (
    <>
      <ComplianceBadgeView issues={issues} notes={notes} onClick={() => setOpen(true)} />
      <Modal open={open} onClose={() => setOpen(false)} title="Ontario labour rules this week" size="lg">
        <div className="space-y-4 text-body">
          {issues === 0 && notes === 0 && <p className="m-0 text-success">Everything assigned this week follows the rules.</p>}
          {issues > 0 && (
            <section>
              <h3 className="mb-1 text-card-title text-danger">Must fix</h3>
              <ul className="list-disc space-y-1 pl-5 text-danger">{data.violations.map((v, i) => <li key={i}>{v.message}</li>)}</ul>
            </section>
          )}
          {data.overtime.length > 0 && (
            <section>
              <h3 className="mb-1 text-card-title text-ink">Overtime</h3>
              <ul className="list-disc space-y-1 pl-5">{data.overtime.map((o, i) => <li key={i}>{o.message}</li>)}</ul>
            </section>
          )}
          {data.warnings.length > 0 && (
            <section>
              <h3 className="mb-1 text-card-title text-ink">Good to know</h3>
              <ul className="list-disc space-y-1 pl-5">{data.warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
            </section>
          )}
          <p className="m-0 text-caption font-normal text-ink-subtle">
            Checks: 8h rest between shifts, 11h off each day, 48h weekly limit, one day off a week, overtime after 44h,
            30-min meal break after 5h, 3-hour rule, minimum wage (${data.minimum_wage.toFixed(2)}/h). Guidance only, not legal advice.
          </p>
        </div>
      </Modal>
    </>
  )
}
