import api from '../lib/axios'
import type { ScheduleDraft, AlgorithmResult } from '../types'

export const scheduleApi = {
  list: () => api.get<ScheduleDraft[]>('/schedules/').then((r) => r.data),
  create: (week_start: string) =>
    api.post<ScheduleDraft>('/schedules/', { week_start }).then((r) => r.data),
  get: (id: string) => api.get<ScheduleDraft>(`/schedules/${id}`).then((r) => r.data),
  publish: (id: string) => api.post(`/schedules/${id}/publish`).then((r) => r.data),
  /** Delete a draft; `discard_shifts` also removes the shifts its build made (kept: swaps, bids, clock-ins). */
  remove: (id: string, discard_shifts = false) => api.delete(`/schedules/${id}`, { params: { discard_shifts } }),
}

export const algorithmApi = {
  listAlgorithms: () =>
    api.get<Array<{ key: string; label: string; description: string; default: boolean }>>('/algorithm/algorithms').then((r) => r.data),

  run: (payload: { week_start: string; algorithm: string; schedule_id?: string; params: Record<string, unknown>; replace_published?: boolean }) =>
    api.post<AlgorithmResult>('/algorithm/run', payload).then((r) => r.data),

  generateFromTemplates: (week_start: string) =>
    api.post('/algorithm/generate-from-templates', null, { params: { week_start } }).then((r) => r.data),
}

export interface ComplianceItem {
  worker_id: string
  worker_name: string
  shift_id: string | null
  date: string | null
  rule: string
  message: string
}

export interface ComplianceReport {
  compliant: boolean
  violations: ComplianceItem[]
  warnings: ComplianceItem[]
  overtime: Array<{ worker_id: string; worker_name: string; hours: number; overtime_hours: number; message: string }>
  minimum_wage: number
}

/** One weekday's opening hours; a close at or before the open runs past midnight. */
export interface StoreDayHours {
  closed: boolean
  open: string | null
  close: string | null
}

/** Keyed "0" (Monday) to "6" (Sunday); null means the day hasn't been set yet. */
export type StoreHours = Record<string, StoreDayHours | null>

export interface SchedulingSettings {
  labour_rules: Record<string, number | boolean | string | null>
  swap_rules: {
    notify_only_eligible: boolean
    auto_approve: boolean
    auto_approve_no_overtime: boolean
    auto_approve_min_hours_notice: number
  }
  availability_rules: { lock_days: number; reminder_days_before_end: number }
  store_hours: StoreHours
  /** Hours the owner plans to schedule per week; null = not set. */
  weekly_hours_budget: number | null
  minimum_wage_today: number
}

export const rulesApi = {
  compliance: (week_start: string) =>
    api.get<ComplianceReport>('/org-settings/compliance', { params: { week_start } }).then((r) => r.data),
  getSettings: () => api.get<SchedulingSettings>('/org-settings/scheduling').then((r) => r.data),
  updateSettings: (payload: Partial<{ labour_rules: Record<string, unknown>; swap_rules: Record<string, unknown>; availability_rules: Record<string, unknown>; store_hours: StoreHours; weekly_hours_budget: number }>) =>
    api.put<SchedulingSettings>('/org-settings/scheduling', payload).then((r) => r.data),
}

export interface AssistantChange {
  shift_id: string
  date: string
  day: string
  time: string
  title: string
  from: string | null
  to: string | null
}

export interface AssistantPreview {
  engine: 'claude' | 'simple'
  understood: string
  operations: Array<Record<string, unknown>>
  changes: AssistantChange[]
  problems: string[]
}

export const assistantApi = {
  status: () => api.get<{ ai_enabled: boolean; examples: string[] }>('/schedule-assistant/status').then((r) => r.data),
  preview: (week_start: string, request: string) =>
    api.post<AssistantPreview>('/schedule-assistant/preview', { week_start, request }).then((r) => r.data),
  apply: (week_start: string, understood: string, operations: Array<Record<string, unknown>>) =>
    api.post<{ applied: number; changes: AssistantChange[]; problems: string[]; undo: AssistantUndoStep[] }>('/schedule-assistant/apply', { week_start, understood, operations }).then((r) => r.data),
  /** Reverse an apply with the `undo` steps it returned; shifts edited since are skipped. */
  undo: (week_start: string, steps: AssistantUndoStep[]) =>
    api.post<{ reverted: number; skipped: number }>('/schedule-assistant/undo', { week_start, steps }).then((r) => r.data),
}

export interface AssistantUndoStep {
  shift_id: string
  before: string | null
  after: string | null
}

/** Pull the server's plain-English error message out of an axios error. */
export function errorMessage(err: unknown, fallback: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail
  return typeof detail === 'string' ? detail : fallback
}
