import api from '../lib/axios'

export type DecisionAction =
  | 'approve_time_off' | 'deny_time_off'
  | 'assign_shift' | 'post_open_shift'
  | 'approve_swap' | 'deny_swap'

export interface DecisionChoice {
  label: string
  action: DecisionAction
  payload: Record<string, unknown>
}

/** One thing Shiftkiq couldn't decide alone, with its suggested fix (from GET /manager/decisions). */
export interface Decision {
  id: string
  kind: 'time_off' | 'open_shift' | 'swap'
  title: string
  body: string
  person: string | null
  /** ISO date the decision is about. */
  when: string
  suggestion: DecisionChoice | null
  alternatives: DecisionChoice[]
}

export interface DecisionsResponse {
  week_start: string
  items: Decision[]
  counts: { time_off: number; open_shift: number; swap: number }
  /** All open shifts count, even those beyond the first few listed. */
  total: number
}

export const managerApi = {
  decisions: (week_start?: string) =>
    api.get<DecisionsResponse>('/manager/decisions', { params: { week_start } }).then((r) => r.data),
  decideTimeOff: (requestId: string, payload: { approve: boolean; reassign?: Array<{ shift_id: string; worker_id: string }> }) =>
    api.post<{ status: string; reassigned: number; left_open: number }>(`/manager/decisions/time-off/${requestId}`, payload).then((r) => r.data),
  offerShift: (shiftId: string, workerId: string) =>
    api.post(`/manager/decisions/open-shift/${shiftId}/assign`, { worker_id: workerId }).then((r) => r.data),
  postShift: (shiftId: string) =>
    api.post<{ notified: number }>(`/manager/decisions/open-shift/${shiftId}/post`).then((r) => r.data),
}
