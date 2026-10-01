/**
 * Status → tone mapping. Mirrors statusColor() in frontend/src/lib/utils.ts,
 * re-expressed as semantic tones so it works in light and dark.
 */
export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'

const TONE_BY_STATUS: Record<string, Tone> = {
  open: 'warning',
  pending: 'warning',
  assigned: 'success',
  approved: 'success',
  accepted: 'success',
  published: 'success',
  clocked_in: 'success',
  pending_approval: 'info',
  cancelled: 'danger',
  denied: 'danger',
  rejected: 'danger',
  flagged: 'warning',
  draft: 'neutral',
  completed: 'neutral',
  archived: 'neutral',
  clocked_out: 'neutral',
  proposed: 'brand',
}

export function toneForStatus(status: string): Tone {
  return TONE_BY_STATUS[status] ?? 'neutral'
}

/** "pending_approval" → "Pending approval" (sentence case, no underscores). */
export function statusLabel(status: string): string {
  const s = status.replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
