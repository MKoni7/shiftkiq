import { useQuery } from '@tanstack/react-query'
import {
  Building2, Users, CheckCircle, Activity, TrendingUp, Calendar,
  Clock, ArrowRightLeft, CreditCard, BarChart3, Crown, Shield,
  UserCog, Zap,
} from 'lucide-react'
import { adminApi, type AdminAnalytics, type GrowthPoint } from '../../api/admin'
import StatCard from '../../components/common/StatCard'
import { PageLoader } from '../../components/common/LoadingSpinner'

// ── Tiny bar chart (no chart lib needed) ──
function MiniBarChart({ data, color = 'bg-brand-500' }: { data: GrowthPoint[]; color?: string }) {
  const max = Math.max(...data.map((d) => d.count), 1)
  return (
    <div className="flex items-end gap-1.5 h-24">
      {data.map((d) => (
        <div key={d.month} className="flex-1 flex flex-col items-center gap-1">
          <span className="text-[10px] font-medium text-slate-500">{d.count}</span>
          <div
            className={`w-full rounded-t ${color} min-h-[4px] transition-all`}
            style={{ height: `${(d.count / max) * 100}%` }}
          />
          <span className="text-[10px] text-slate-400">
            {new Date(d.month + '-15').toLocaleDateString('en', { month: 'short' })}
          </span>
        </div>
      ))}
    </div>
  )
}

// ── Horizontal distribution bar ──
function DistributionBar({ segments }: { segments: { label: string; value: number; color: string }[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  return (
    <div className="space-y-2">
      <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
        {segments.filter(s => s.value > 0).map((s) => (
          <div
            key={s.label}
            className={`${s.color} transition-all`}
            style={{ width: `${(s.value / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {segments.map((s) => (
          <div key={s.label} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className={`w-2.5 h-2.5 rounded-full ${s.color}`} />
            {s.label}: {s.value}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Status pill counts ──
function StatusPills({ data, colorMap }: { data: Record<string, number>; colorMap: Record<string, string> }) {
  const entries = Object.entries(data)
  if (entries.length === 0) return <p className="text-sm text-slate-400">No data</p>
  return (
    <div className="flex flex-wrap gap-2">
      {entries.map(([status, count]) => (
        <span
          key={status}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${colorMap[status] ?? 'bg-slate-100 text-slate-600'}`}
        >
          {status.replace('_', ' ')} <span className="font-bold">{count}</span>
        </span>
      ))}
    </div>
  )
}

const PLAN_COLORS: Record<string, string> = {
  starter: 'bg-blue-400',
  growth: 'bg-emerald-400',
  business: 'bg-purple-400',
  enterprise: 'bg-amber-400',
}

const STATUS_PILL_COLORS: Record<string, string> = {
  open: 'bg-blue-50 text-blue-700',
  assigned: 'bg-indigo-50 text-indigo-700',
  completed: 'bg-green-50 text-green-700',
  cancelled: 'bg-red-50 text-red-700',
  draft: 'bg-slate-100 text-slate-600',
  published: 'bg-green-50 text-green-700',
  archived: 'bg-amber-50 text-amber-700',
  pending: 'bg-yellow-50 text-yellow-700',
  pending_approval: 'bg-orange-50 text-orange-700',
  approved: 'bg-green-50 text-green-700',
  denied: 'bg-red-50 text-red-700',
  active: 'bg-green-50 text-green-700',
  trialing: 'bg-blue-50 text-blue-700',
  canceled: 'bg-red-50 text-red-700',
  past_due: 'bg-amber-50 text-amber-700',
}

export default function AdminDashboard() {
  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: adminApi.getStats,
  })

  const { data: analytics, isLoading: analyticsLoading } = useQuery({
    queryKey: ['admin-analytics'],
    queryFn: adminApi.getAnalytics,
  })

  const { data: orgs = [] } = useQuery({
    queryKey: ['admin-orgs'],
    queryFn: adminApi.listOrgs,
  })

  if (statsLoading || analyticsLoading) return <PageLoader />

  const a = analytics as AdminAnalytics | undefined
  const recentOrgs = orgs.slice(0, 5)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-800">System Overview</h2>
        <p className="text-slate-500 text-sm mt-1">Platform analytics and organization management.</p>
      </div>

      {/* ── Top-level stat cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Total Organizations"
          value={stats?.total_organizations ?? 0}
          icon={<Building2 size={22} />}
          subtitle={a ? `+${a.last_30_days.new_orgs} this month` : undefined}
        />
        <StatCard
          title="Active Organizations"
          value={stats?.active_organizations ?? 0}
          icon={<CheckCircle size={22} />}
          color="bg-green-50 text-green-600"
        />
        <StatCard
          title="Total Users"
          value={stats?.total_users ?? 0}
          icon={<Users size={22} />}
          color="bg-purple-50 text-purple-600"
          subtitle={a ? `+${a.last_30_days.new_users} this month` : undefined}
        />
        <StatCard
          title="Active Users"
          value={stats?.active_users ?? 0}
          icon={<Activity size={22} />}
          color="bg-blue-50 text-blue-600"
        />
      </div>

      {/* ── Growth charts ── */}
      {a && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp size={18} className="text-brand-500" />
              <h3 className="font-semibold text-slate-800">Organization Growth</h3>
              <span className="text-xs text-slate-400 ml-auto">Last 6 months</span>
            </div>
            <MiniBarChart data={a.org_growth} color="bg-brand-500" />
          </div>
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4">
              <TrendingUp size={18} className="text-purple-500" />
              <h3 className="font-semibold text-slate-800">User Growth</h3>
              <span className="text-xs text-slate-400 ml-auto">Last 6 months</span>
            </div>
            <MiniBarChart data={a.user_growth} color="bg-purple-500" />
          </div>
        </div>
      )}

      {/* ── 30-day Activity Summary ── */}
      {a && (
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Zap size={18} className="text-amber-500" />
            <h3 className="font-semibold text-slate-800">30-Day Activity</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'New Users', value: a.last_30_days.new_users, icon: <Users size={16} />, c: 'text-purple-600 bg-purple-50' },
              { label: 'New Orgs', value: a.last_30_days.new_orgs, icon: <Building2 size={16} />, c: 'text-brand-600 bg-brand-50' },
              { label: 'Shifts', value: a.last_30_days.shifts_created, icon: <Calendar size={16} />, c: 'text-blue-600 bg-blue-50' },
              { label: 'Schedules', value: a.last_30_days.schedules_created, icon: <BarChart3 size={16} />, c: 'text-green-600 bg-green-50' },
              { label: 'Time Off', value: a.last_30_days.time_off_requests, icon: <Clock size={16} />, c: 'text-amber-600 bg-amber-50' },
              { label: 'Swaps', value: a.last_30_days.swap_requests, icon: <ArrowRightLeft size={16} />, c: 'text-indigo-600 bg-indigo-50' },
            ].map((item) => (
              <div key={item.label} className="text-center p-3 rounded-xl bg-slate-50">
                <div className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${item.c} mb-2`}>
                  {item.icon}
                </div>
                <p className="text-xl font-bold text-slate-800">{item.value}</p>
                <p className="text-xs text-slate-500">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Subscriptions + Role Distribution ── */}
      {a && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard size={18} className="text-emerald-500" />
              <h3 className="font-semibold text-slate-800">Subscriptions by Plan</h3>
            </div>
            <DistributionBar
              segments={['starter', 'growth', 'business', 'enterprise'].map((p) => ({
                label: p.charAt(0).toUpperCase() + p.slice(1),
                value: a.subscription_plans[p] ?? 0,
                color: PLAN_COLORS[p],
              }))}
            />
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-500 mb-2">By Status</p>
              <StatusPills data={a.subscription_statuses} colorMap={STATUS_PILL_COLORS} />
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Users size={18} className="text-indigo-500" />
              <h3 className="font-semibold text-slate-800">User Roles</h3>
            </div>
            <DistributionBar
              segments={[
                { label: 'Owners', value: a.role_distribution['owner'] ?? 0, color: 'bg-amber-400' },
                { label: 'Managers', value: a.role_distribution['manager'] ?? 0, color: 'bg-indigo-400' },
                { label: 'Workers', value: a.role_distribution['worker'] ?? 0, color: 'bg-blue-400' },
              ]}
            />
          </div>
        </div>
      )}

      {/* ── Shifts + Schedules ── */}
      {a && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar size={18} className="text-blue-500" />
              <h3 className="font-semibold text-slate-800">Shifts</h3>
              <span className="ml-auto text-sm font-bold text-slate-700">{a.shifts.total.toLocaleString()} total</span>
            </div>
            <StatusPills data={a.shifts.by_status} colorMap={STATUS_PILL_COLORS} />
          </div>

          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <BarChart3 size={18} className="text-green-500" />
              <h3 className="font-semibold text-slate-800">Schedules</h3>
              <span className="ml-auto text-sm font-bold text-slate-700">{a.schedules.total.toLocaleString()} total</span>
            </div>
            <StatusPills data={a.schedules.by_status} colorMap={STATUS_PILL_COLORS} />
            {Object.keys(a.schedules.by_algorithm).length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-medium text-slate-500 mb-2">By Algorithm</p>
                <StatusPills
                  data={a.schedules.by_algorithm}
                  colorMap={{
                    basic: 'bg-blue-50 text-blue-700',
                    balanced_hours: 'bg-emerald-50 text-emerald-700',
                    seniority: 'bg-amber-50 text-amber-700',
                    min_cost: 'bg-purple-50 text-purple-700',
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Time Off + Swaps ── */}
      {a && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Clock size={18} className="text-amber-500" />
              <h3 className="font-semibold text-slate-800">Time Off Requests</h3>
            </div>
            <StatusPills data={a.time_off} colorMap={STATUS_PILL_COLORS} />
          </div>
          <div className="card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ArrowRightLeft size={18} className="text-indigo-500" />
              <h3 className="font-semibold text-slate-800">Shift Swaps</h3>
            </div>
            <StatusPills data={a.swaps} colorMap={STATUS_PILL_COLORS} />
          </div>
        </div>
      )}

      {/* ── Top Organizations ── */}
      {a && a.top_organizations.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center gap-2 mb-4">
            <Crown size={18} className="text-amber-500" />
            <h3 className="font-semibold text-slate-800">Top Organizations by Users</h3>
          </div>
          <div className="space-y-2">
            {a.top_organizations.map((org, i) => (
              <div key={org.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg">
                <span className="flex items-center justify-center w-7 h-7 rounded-full bg-slate-200 text-xs font-bold text-slate-600">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-800 truncate">{org.name}</p>
                  <p className="text-xs text-slate-500">
                    {org.user_count} user{org.user_count !== 1 ? 's' : ''}
                    {org.plan && <> &bull; {org.plan.charAt(0).toUpperCase() + org.plan.slice(1)}</>}
                  </p>
                </div>
                <span className={`badge text-xs ${org.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {org.is_active ? 'Active' : 'Disabled'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Recent organizations ── */}
      <div className="card p-5">
        <h3 className="section-title mb-4">Recently Created</h3>
        {recentOrgs.length === 0 ? (
          <p className="text-slate-400 text-sm text-center py-6">No organizations yet. Create one from the Organizations page.</p>
        ) : (
          <div className="space-y-3">
            {recentOrgs.map((org) => (
              <div key={org.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                <div>
                  <p className="font-medium text-slate-800">{org.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Owner: {org.owner_name ?? 'No owner'} &bull; {org.user_count} user{org.user_count !== 1 ? 's' : ''}
                    {org.subscription_plan && <> &bull; {org.subscription_plan}</>}
                  </p>
                </div>
                <span className={`badge ${org.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {org.is_active ? 'Active' : 'Disabled'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
