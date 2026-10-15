import { useState, useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { User as UserIcon, Lock, Save, Settings, Bell, Mail, Calendar, ArrowRightLeft, Clock, Newspaper } from 'lucide-react'
import { usersApi } from '../../api/users'
import { useAuthStore } from '../../store/authStore'
import { getApiError } from '../../lib/utils'
import type { NotificationPreferences } from '../../types'
import { SegmentedControl } from '../../ui'
import { useThemeStore, type ThemePreference } from '../../store/themeStore'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { workerNav, workerTabs } from '../../components/layout/nav'
import { showErrorToast, showToast } from '../../lib/toast'

interface ProfileForm {
  first_name: string
  last_name: string
  email: string
  phone: string
}

interface PasswordForm {
  current_password: string
  new_password: string
  confirm_password: string
}

export default function ProfilePage() {
  const { user, fetchMe } = useAuthStore()
  const [tab, setTab] = useState<'profile' | 'password' | 'settings'>('profile')

  const { register: rProfile, handleSubmit: hProfile } = useForm<ProfileForm>({
    defaultValues: {
      first_name: user?.first_name ?? '',
      last_name: user?.last_name ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
    },
  })

  const { register: rPw, handleSubmit: hPw, reset: resetPw } = useForm<PasswordForm>()

  const profileMut = useMutation({
    mutationFn: (d: ProfileForm) => {
      const payload: Record<string, unknown> = { first_name: d.first_name, last_name: d.last_name, phone: d.phone || null }
      return usersApi.updateMe(payload)
    },
    onSuccess: () => { fetchMe(); showToast('Profile updated') },
    onError: (e) => showErrorToast(getApiError(e, 'Update failed')),
  })

  const pwMut = useMutation({
    mutationFn: (d: PasswordForm) => usersApi.changePassword(d.current_password, d.new_password),
    onSuccess: () => { showToast('Password changed'); resetPw() },
    onError: (e) => showErrorToast(getApiError(e, 'Password change failed')),
  })

  const onPwSubmit = (d: PasswordForm) => {
    if (d.new_password !== d.confirm_password) { showErrorToast('Passwords do not match'); return }
    if (d.new_password.length < 6) { showErrorToast('Password must be at least 6 characters'); return }
    pwMut.mutate(d)
  }

  return (
    <div className="max-w-xl space-y-6">
      {user?.role === 'worker' && <WorkerMoreLinks />}
      {/* User card */}
      <div className="card p-6 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-brand-600 flex items-center justify-center text-white text-xl font-bold uppercase">
          {user?.first_name?.[0]}{user?.last_name?.[0]}
        </div>
        <div>
          <p className="text-lg font-semibold text-slate-900">{user?.full_name}</p>
          <p className="text-sm text-slate-500">{user?.email}</p>
          <p className="text-xs text-slate-400 capitalize mt-0.5">{user?.role}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-lg p-1">
        <button
          onClick={() => setTab('profile')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${
            tab === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <UserIcon size={16} /> Profile
        </button>
        <button
          onClick={() => setTab('password')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${
            tab === 'password' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Lock size={16} /> Password
        </button>
        <button
          onClick={() => setTab('settings')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-colors ${
            tab === 'settings' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Settings size={16} /> Settings
        </button>
      </div>

      {/* Profile tab */}
      {tab === 'profile' && (
        <form onSubmit={hProfile((d) => profileMut.mutate(d))} className="card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">First name</label>
              <input {...rProfile('first_name', { required: true })} className="input" />
            </div>
            <div>
              <label className="label">Last name</label>
              <input {...rProfile('last_name', { required: true })} className="input" />
            </div>
          </div>
          <div>
            <label className="label">Email</label>
            <input value={user?.email ?? ''} disabled className="input bg-slate-50 text-slate-400 cursor-not-allowed" />
            <p className="text-xs text-slate-400 mt-1">Email cannot be changed. Contact your administrator.</p>
          </div>
          <div>
            <label className="label">Phone</label>
            <input {...rProfile('phone')} className="input" placeholder="(optional)" />
          </div>
          <button type="submit" disabled={profileMut.isPending} className="btn-primary">
            <Save size={16} /> {profileMut.isPending ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      )}

      {/* Password tab */}
      {tab === 'password' && (
        <form onSubmit={hPw(onPwSubmit)} className="card p-6 space-y-4">
          <div>
            <label className="label">Current password</label>
            <input {...rPw('current_password', { required: true })} type="password" className="input" />
          </div>
          <div>
            <label className="label">New password</label>
            <input {...rPw('new_password', { required: true })} type="password" className="input" placeholder="At least 6 characters" />
          </div>
          <div>
            <label className="label">Confirm new password</label>
            <input {...rPw('confirm_password', { required: true })} type="password" className="input" />
          </div>
          <button type="submit" disabled={pwMut.isPending} className="btn-primary">
            <Lock size={16} /> {pwMut.isPending ? 'Changing…' : 'Change Password'}
          </button>
        </form>
      )}

      {/* Settings tab */}
      {tab === 'settings' && (
        <div className="space-y-4">
          <AppearanceSettings />
          <NotificationSettings />
        </div>
      )}
    </div>
  )
}


// ── Worker "Me" tab on phones: pages the TabBar doesn't reach ───────────────

function WorkerMoreLinks() {
  const extra = workerNav.flatMap((g) => g.items).filter((i) => !workerTabs.some((t) => t.href === i.href))
  return (
    <nav aria-label="More" className="card divide-y divide-border overflow-hidden lg:hidden">
      {extra.map(({ href, label, icon: Icon }) => (
        <Link key={href} to={href} className="flex h-12 items-center gap-3 px-4 text-body font-medium text-ink no-underline hover:bg-surface-subtle">
          <Icon size={18} className="text-ink-muted" aria-hidden />
          {label}
          <ChevronRight size={16} className="ml-auto text-ink-subtle" aria-hidden />
        </Link>
      ))}
    </nav>
  )
}


// ── Appearance Settings Component ────────────────────────────────────────────

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

function AppearanceSettings() {
  const { preference, setPreference } = useThemeStore()
  return (
    <div className="card p-5 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1">
        <p className="text-card-title text-ink">Appearance</p>
        <p className="text-small text-ink-muted">System follows your device's light or dark setting.</p>
      </div>
      <SegmentedControl label="Theme" options={THEME_OPTIONS} value={preference} onChange={setPreference} />
    </div>
  )
}


// ── Notification Settings Component ──────────────────────────────────────────

const TOGGLE_SETTINGS: {
  key: keyof NotificationPreferences
  label: string
  description: string
  icon: typeof Bell
}[] = [
  { key: 'schedule_published', label: 'Schedule Published', description: 'When a new schedule is published for your team', icon: Calendar },
  { key: 'shift_assigned', label: 'Shift Assigned', description: 'When you are assigned to a shift', icon: Calendar },
  { key: 'shift_cancelled', label: 'Shift Cancelled', description: 'When a shift you are on is cancelled', icon: Calendar },
  { key: 'shift_updated', label: 'Shift Updated', description: 'When details of your shift change', icon: Calendar },
  { key: 'swap_requests', label: 'Swap Requests', description: 'Shift swap and pickup requests', icon: ArrowRightLeft },
  { key: 'time_off_status', label: 'Time Off Updates', description: 'When your time-off request is approved or denied', icon: Clock },
  { key: 'shift_reminders', label: 'Shift Reminders', description: 'Reminders before your upcoming shifts', icon: Bell },
  { key: 'news_posts', label: 'News & Announcements', description: 'Organization news from your manager', icon: Newspaper },
  { key: 'email_notifications', label: 'Email Notifications', description: 'Also receive notifications by email', icon: Mail },
]

function NotificationSettings() {
  const qc = useQueryClient()
  const { data: prefs, isLoading } = useQuery({
    queryKey: ['notification-preferences'],
    queryFn: usersApi.getPreferences,
  })

  const updateMut = useMutation({
    mutationFn: (update: Partial<NotificationPreferences>) => usersApi.updatePreferences(update),
    onSuccess: (data) => {
      qc.setQueryData(['notification-preferences'], data)
      showToast('Settings saved')
    },
    onError: (e) => showErrorToast(getApiError(e, 'Failed to save')),
  })

  const handleToggle = (key: keyof NotificationPreferences) => {
    if (!prefs) return
    updateMut.mutate({ [key]: !prefs[key] } as Partial<NotificationPreferences>)
  }

  const handleOpenShifts = (value: string) => {
    updateMut.mutate({ open_shifts: value as NotificationPreferences['open_shifts'] })
  }

  if (isLoading || !prefs) {
    return <div className="card p-6 text-center text-slate-400 text-sm">Loading settings…</div>
  }

  return (
    <div className="space-y-4">
      {/* Open Shifts — special 3-way toggle */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center gap-2 mb-1">
          <Calendar size={18} className="text-brand-500" />
          <div>
            <p className="font-medium text-slate-800">Open Shift Notifications</p>
            <p className="text-xs text-slate-500">Choose which open shifts you want to be notified about</p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { value: 'all', label: 'All Shifts', desc: 'Every open shift' },
            { value: 'matching', label: 'Matching Only', desc: 'Shifts in your availability' },
            { value: 'none', label: 'None', desc: 'No open shift alerts' },
          ].map((opt) => (
            <button
              key={opt.value}
              onClick={() => handleOpenShifts(opt.value)}
              className={`p-3 rounded-lg border-2 text-left transition-colors ${
                prefs.open_shifts === opt.value
                  ? 'border-brand-500 bg-brand-50'
                  : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              <p className={`text-sm font-medium ${prefs.open_shifts === opt.value ? 'text-brand-700' : 'text-slate-700'}`}>
                {opt.label}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{opt.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Toggle settings */}
      <div className="card divide-y divide-slate-100">
        {TOGGLE_SETTINGS.map(({ key, label, description, icon: Icon }) => (
          <div key={key} className="flex items-center gap-3 px-5 py-4">
            <Icon size={18} className="text-slate-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-slate-800">{label}</p>
              <p className="text-xs text-slate-500">{description}</p>
            </div>
            <button
              onClick={() => handleToggle(key)}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                prefs[key] ? 'bg-brand-500' : 'bg-slate-300'
              }`}
              role="switch"
              aria-checked={!!prefs[key]}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  prefs[key] ? 'translate-x-5' : ''
                }`}
              />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
