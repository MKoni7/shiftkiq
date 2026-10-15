import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeftRight, Check } from 'lucide-react'
import { managerApi, type Decision, type DecisionChoice } from '../../api/manager'
import { swapApi } from '../../api/swap'
import { getApiError } from '../../lib/utils'
import { showToast } from '../../lib/toast'
import { Button, Callout, DecisionItem, EmptyState, type Tone } from '../../ui'

const KIND: Record<Decision['kind'], { label: string; tone: Tone }> = {
  time_off: { label: 'Time off', tone: 'info' },
  open_shift: { label: 'Open shift', tone: 'warning' },
  swap: { label: 'Swap', tone: 'info' },
}

export function useDecisions(weekStart?: string) {
  return useQuery({
    queryKey: ['manager-decisions', weekStart ?? 'current'],
    queryFn: () => managerApi.decisions(weekStart),
    refetchInterval: 60_000,
  })
}

async function run(choice: DecisionChoice): Promise<string> {
  const p = choice.payload as Record<string, string> & { reassign?: Array<{ shift_id: string; worker_id: string }> }
  switch (choice.action) {
    case 'approve_time_off': {
      const r = await managerApi.decideTimeOff(p.request_id, { approve: true, reassign: p.reassign ?? [] })
      return r.reassigned ? `Time off approved, ${r.reassigned} shift${r.reassigned === 1 ? '' : 's'} reassigned`
        : r.left_open ? `Time off approved, ${r.left_open} shift${r.left_open === 1 ? '' : 's'} left open` : 'Time off approved'
    }
    case 'deny_time_off':
      await managerApi.decideTimeOff(p.request_id, { approve: false })
      return 'Time off declined'
    case 'assign_shift':
      await managerApi.offerShift(p.shift_id, p.worker_id)
      return 'Shift given'
    case 'post_open_shift': {
      const r = await managerApi.postShift(p.shift_id)
      return `Posted to ${r.notified} eligible ${r.notified === 1 ? 'person' : 'people'}`
    }
    case 'approve_swap':
      await swapApi.reviewSwap(p.swap_id, { status: 'approved' })
      return 'Swap approved'
    case 'deny_swap':
      await swapApi.reviewSwap(p.swap_id, { status: 'denied' })
      return 'Swap declined'
  }
}

/**
 * "Needs your decision": each item pairs the problem with Shiftkiq's suggested fix as the primary
 * action. `variant="card"` is the phone layout (big full-width buttons).
 */
export default function DecisionList({ items, variant = 'row' }: { items: Decision[]; variant?: 'row' | 'card' }) {
  const qc = useQueryClient()
  const [error, setError] = useState<{ id: string; message: string } | null>(null)
  const act = useMutation({
    mutationFn: ({ choice }: { id: string; choice: DecisionChoice }) => run(choice),
    onSuccess: (message) => {
      setError(null)
      showToast(message)
      for (const key of ['manager-decisions', 'shifts', 'swaps', 'time-off', 'compliance', 'audit']) qc.invalidateQueries({ queryKey: [key] })
    },
    onError: (e, { id }) => setError({ id, message: getApiError(e, "That didn't work. Refresh and try again.") }),
  })

  if (!items.length) {
    return <EmptyState icon={Check} title="Nothing needs you right now" className="py-10">Shiftkiq will list time off, open shifts and swaps here when they need a decision.</EmptyState>
  }

  const busy = (id: string) => act.isPending && act.variables?.id === id
  const button = (d: Decision, c: DecisionChoice, kind: 'primary' | 'secondary' | 'ghost') => (
    <Button
      key={c.label}
      size={variant === 'card' ? 'md' : 'sm'}
      variant={kind}
      icon={kind === 'primary' && c.action.startsWith('approve') ? Check : undefined}
      loading={busy(d.id) && act.variables?.choice === c}
      disabled={act.isPending}
      onClick={() => act.mutate({ id: d.id, choice: c })}
    >
      {c.label}
    </Button>
  )

  return (
    <div className={variant === 'card' ? 'flex flex-col gap-3' : 'divide-y divide-border'}>
      {items.map((d) => {
        const meta = new Date(`${d.when}T12:00:00`).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })
        return (
          <div key={d.id}>
            <DecisionItem
              variant={variant}
              title={d.title}
              kind={KIND[d.kind].label}
              kindTone={KIND[d.kind].tone}
              person={d.kind === 'time_off' ? d.person ?? undefined : undefined}
              icon={d.kind === 'open_shift' ? AlertTriangle : d.kind === 'swap' ? ArrowLeftRight : undefined}
              iconTone={d.kind === 'open_shift' ? 'warning' : 'brand'}
              meta={variant === 'card' ? meta : undefined}
              actions={<>
                {d.suggestion && button(d, d.suggestion, 'primary')}
                {d.alternatives.map((a) => button(d, a, a.action.startsWith('deny') ? 'ghost' : 'secondary'))}
              </>}
            >
              {d.body}
            </DecisionItem>
            {error?.id === d.id && <Callout tone="danger" title="Nothing was changed" className="mx-5 mb-4">{error.message}</Callout>}
          </div>
        )
      })}
    </div>
  )
}
