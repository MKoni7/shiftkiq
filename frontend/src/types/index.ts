// ── Domain types ─────────────────────────────────────────────────────────────

export interface CustomRole {
  id: string
  organization_id: string
  name: string
  description: string | null
  color: string
  /** Order of the privilege levels, 1 = highest. */
  rank: number
  can_manage_schedule: boolean
  can_manage_employees: boolean
  can_approve_requests: boolean
  can_view_reports: boolean
  can_manage_settings: boolean
  can_manage_billing: boolean
  created_at: string
}

export interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  full_name: string
  phone: string | null
  role: 'manager' | 'worker' | 'admin' | 'owner'
  organization_id: string
  worker_type_id: string | null
  worker_type_name: string | null
  worker_type_color: string | null
  worker_type_ids: string[]
  worker_type_names: string[]
  worker_type_colors: string[]
  hourly_rate: number | null
  overtime_multiplier: number
  max_hours_per_week: number
  min_hours_per_week: number
  seniority_date: string | null
  is_active: boolean
  is_schedulable: boolean
  notification_preferences: NotificationPreferences
  custom_role_id: string | null
  custom_role: CustomRole | null
  created_at: string
}

export interface NotificationPreferences {
  open_shifts: 'all' | 'matching' | 'none'
  schedule_published: boolean
  shift_assigned: boolean
  shift_cancelled: boolean
  shift_updated: boolean
  swap_requests: boolean
  time_off_status: boolean
  shift_reminders: boolean
  news_posts: boolean
  email_notifications: boolean
}

export interface Organization {
  id: string
  name: string
  slug: string
  timezone: string
  invite_code: string
  settings: Record<string, unknown>
  is_active: boolean
  created_at: string
}

export interface WorkerType {
  id: string
  organization_id: string
  name: string
  color: string
  description: string | null
  required_skills: string[]
  worker_count: number
  created_at: string
}

export interface Shift {
  id: string
  organization_id: string
  schedule_id: string | null
  template_id: string | null
  title: string
  date: string
  start_time: string
  end_time: string
  worker_type_id: string
  worker_type_name: string | null
  worker_type_color: string | null
  required_count: number
  location: string | null
  notes: string | null
  handover_notes: string | null
  status: 'open' | 'assigned' | 'completed' | 'cancelled'
  assigned_to: string | null
  assigned_worker_name: string | null
  is_open_for_pickup: boolean
  is_urgent: boolean
  original_worker_id: string | null
  call_out_reason: string | null
  called_out_at: string | null
  duration_hours: number
  created_at: string
}

export interface TimeClockEntry {
  id: string
  organization_id: string
  user_id: string
  user_name: string | null
  shift_id: string | null
  shift_title: string | null
  shift_date: string | null
  clock_in: string
  clock_out: string | null
  total_hours: number | null
  notes: string | null
  manager_notes: string | null
  status: 'clocked_in' | 'clocked_out' | 'approved' | 'flagged'
  created_at: string
}

export interface TimeClockSummary {
  user_id: string
  user_name: string
  scheduled_hours: number
  actual_hours: number
  variance: number
  entries: number
}

export interface TemplateSlot {
  id: string
  worker_type_id: string
  worker_type_name: string | null
  worker_type_color: string | null
  required_count: number
}

export interface TemplateRoleRequirement {
  id: string
  custom_role_id: string
  custom_role_name: string | null
  custom_role_color: string | null
  required_count: number
}

export interface ShiftTemplate {
  id: string
  organization_id: string
  name: string
  day_of_week: number
  start_time: string
  end_time: string
  worker_type_id: string | null
  worker_type_name: string | null
  worker_type_color: string | null
  required_count: number
  slots: TemplateSlot[]
  role_requirements: TemplateRoleRequirement[]
  location: string | null
  flexible_roles: boolean
  notes: string | null
  created_at: string
}

export interface Availability {
  id: string
  worker_id: string
  week_start: string
  day_of_week: number
  start_time: string
  end_time: string
  notes: string | null
}

export interface TimeOffRequest {
  id: string
  worker_id: string
  worker_name: string | null
  start_date: string
  end_date: string
  reason: string | null
  status: 'pending' | 'approved' | 'denied'
  manager_notes: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  created_at: string
}

export interface SwapRequest {
  id: string
  shift_id: string
  shift_title: string | null
  shift_date: string | null
  requester_id: string
  requester_name: string | null
  target_worker_id: string | null
  target_worker_name: string | null
  responder_id: string | null
  responder_name: string | null
  status: 'pending' | 'pending_approval' | 'approved' | 'denied' | 'cancelled'
  reason: string | null
  manager_notes: string | null
  created_at: string
  reviewed_at?: string | null
}

export interface ShiftBid {
  id: string
  shift_id: string
  worker_id: string
  worker_name: string | null
  priority: number
  message: string | null
  status: 'pending' | 'accepted' | 'rejected'
  created_at: string
}

export interface Notification {
  id: string
  title: string
  message: string
  type: string
  is_read: boolean
  meta: Record<string, unknown>
  created_at: string
}

export interface ScheduleDraft {
  id: string
  organization_id: string
  week_start: string
  status: 'draft' | 'published' | 'archived'
  algorithm_used: string | null
  coverage_pct: number | null
  estimated_cost: number | null
  published_at: string | null
  created_at: string
  shift_count: number
  filled_count: number
}

export interface AlgorithmResult {
  schedule_id: string
  week_start: string
  algorithm: string
  assignments: Array<{
    shift_id: string
    worker_id: string
    worker_name: string | null
    shift_title: string | null
    shift_date: string | null
  }>
  shift_preview: Array<{
    shift_id: string
    title: string
    date: string
    day_of_week: string
    start_time: string
    end_time: string
    location: string
    worker_type_name: string
    required_count: number
    assigned_count: number
    worker_names: string[]
    worker_ids: string[]
    hours: number
    fully_covered: boolean
    locked?: boolean
    unfilled_reason?: string
  }>
  unassigned_shift_ids: string[]
  stats: {
    coverage_pct: number
    total_shifts: number
    filled_shifts: number
    unassigned_shifts: number
    estimated_cost: number
    overtime_hours: number
    overtime_cost: number
    budget_limit?: number | null
    hours_distribution: Record<string, number>
    warnings: string[]
    locked_shifts?: number
  }
}

// ── Auth types ─────────────────────────────────────────────────────────────

export interface AuthState {
  user: User | null
  token: string | null
}

export interface LoginPayload {
  email: string
  password: string
}

export interface RegisterPayload {
  email: string
  password: string
  first_name: string
  last_name: string
  organization_name: string
}

export interface WorkerRegisterPayload {
  email: string
  password: string
  first_name: string
  last_name: string
  invite_code: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
  user_id: string
  role: string
  organization_id: string
  full_name: string
}

// ── Messaging types ───────────────────────────────────────────────────────

export interface ParticipantSummary {
  user_id: string
  full_name: string
  role: string
  worker_type_name: string | null
}

export interface MessageItem {
  id: string
  conversation_id: string
  sender_id: string
  sender_name: string
  body: string
  is_system: boolean
  delivered: boolean
  read: boolean
  delivered_at: string | null
  read_at: string | null
  created_at: string
}

export interface ConversationItem {
  id: string
  title: string | null
  is_group: boolean
  is_team_chat: boolean
  participants: ParticipantSummary[]
  last_message: MessageItem | null
  unread_count: number
  created_at: string
}

// ── Subscription types ────────────────────────────────────────────────────

export interface SubscriptionPlan {
  id: string
  name: string
  employee_limit: number
  price_monthly: number
  price_yearly: number
  stripe_price_monthly: string
  stripe_price_yearly: string
}

export interface Subscription {
  id: string
  organization_id: string
  plan: 'standard' | 'enterprise'
  status: 'trialing' | 'active' | 'past_due' | 'canceled' | 'unpaid' | 'incomplete'
  employee_limit: number
  current_period_start: string | null
  current_period_end: string | null
  stripe_customer_id: string | null
  created_at: string
}
