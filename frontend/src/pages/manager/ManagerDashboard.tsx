import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Users, Calendar, Clock, AlertTriangle, TrendingUp, CheckCircle, ArrowRight, ClipboardList, ArrowLeftRight, Cpu, Pin, PhoneOff } from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import { shiftsApi } from '../../api/shifts'
import { usersApi } from '../../api/users'
import { timeOffApi } from '../../api/timeOff'
import { swapApi } from '../../api/swap'
import { newsApi } from '../../api/news'
import AnnouncementBanner from '../../components/common/AnnouncementBanner'
import { toISODateString, getMondayOfWeek } from '../../lib/utils'
import StatCard from '../../components/common/StatCard'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { StatusBadge } from '../../ui'

export default function ManagerDashboard() {
  const navigate = useNavigate()
  const today = new Date()
  const weekStart = getMondayOfWeek(today)
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)

  const { data: shifts = [], isLoading: loadingShifts } = useQuery({
    queryKey: ['shifts', 'week', toISODateString(weekStart)],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(weekStart), week_end: toISODateString(weekEnd) }),
  })

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: usersApi.list,
  })

  const { data: timeOffRequests = [] } = useQuery({
    queryKey: ['time-off', 'pending'],
    queryFn: () => timeOffApi.listAll('pending'),
  })

  const { data: swaps = [] } = useQuery({
    queryKey: ['swaps', 'all'],
    queryFn: swapApi.allSwaps,
  })

  const { data: newsPosts = [] } = useQuery({
    queryKey: ['news'],
    queryFn: newsApi.list,
  })

  const { data: callOuts = [] } = useQuery({
    queryKey: ['call-outs'],
    queryFn: () => shiftsApi.listCallOuts(7),
  })

  if (loadingShifts) return <PageLoader />

  const totalShifts = shifts.length
  const assignedShifts = shifts.filter((s) => s.status === 'assigned' || s.status === 'completed').length
  const openShifts = shifts.filter((s) => s.is_open_for_pickup).length
  const workers = users.filter((u) => u.role === 'worker' && u.is_active)
  const coveragePct = totalShifts ? Math.round((assignedShifts / totalShifts) * 100) : 0
  const pendingSwaps = swaps.filter((s) => s.status === 'pending').length

  const todayShifts = shifts
    .filter((s) => s.date === toISODateString(today))
    .sort((a, b) => a.start_time.localeCompare(b.start_time))

  // Quick actions with pending counts
  const quickActions = [
    { label: 'Build Schedule', sublabel: `${totalShifts} shifts this week`, to: '/manager/schedule', icon: Calendar, color: 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100' },
    { label: 'Run AI Scheduler', sublabel: 'Auto-fill roster', to: '/manager/algorithm', icon: Cpu, color: 'bg-purple-50 text-purple-600 hover:bg-purple-100' },
    ...(timeOffRequests.length > 0 ? [{ label: 'Time Off Requests', sublabel: `${timeOffRequests.length} pending`, to: '/manager/time-off', icon: ClipboardList, color: 'bg-amber-50 text-amber-600 hover:bg-amber-100' }] : []),
    ...(pendingSwaps > 0 ? [{ label: 'Shift Requests', sublabel: `${pendingSwaps} pending`, to: '/manager/shift-swaps', icon: ArrowLeftRight, color: 'bg-orange-50 text-orange-600 hover:bg-orange-100' }] : []),
  ]

  return (
    <div className="space-y-6">
      <AnnouncementBanner />
      {/* Welcome */}
      <div>
        <h1 className="page-title">Good {today.getHours() < 12 ? 'morning' : today.getHours() < 17 ? 'afternoon' : 'evening'} 👋</h1>
        <p className="text-slate-500 text-sm mt-1">
          Week of {format(weekStart, 'MMMM d')} – {format(weekEnd, 'MMMM d, yyyy')}
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          title="Weekly Coverage"
          value={`${coveragePct}%`}
          subtitle={`${assignedShifts} of ${totalShifts} shifts filled`}
          icon={<TrendingUp size={22} />}
          color={coveragePct >= 80 ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600'}
        />
        <StatCard
          title="Active Workers"
          value={workers.length}
          subtitle={`${users.filter((u) => u.role === 'manager' || u.role === 'owner').length} managers`}
          icon={<Users size={22} />}
        />
        <StatCard
          title="Shifts This Week"
          value={totalShifts}
          subtitle={`${totalShifts - assignedShifts} unassigned`}
          icon={<Calendar size={22} />}
          color="bg-indigo-50 text-indigo-600"
        />
        <StatCard
          title="Open for Pickup"
          value={openShifts}
          subtitle="Workers can claim these"
          icon={<AlertTriangle size={22} />}
          color={openShifts > 0 ? 'bg-red-50 text-red-600' : 'bg-slate-50 text-slate-400'}
        />
      </div>

      {/* Quick Actions */}
      {quickActions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {quickActions.map((a) => (
            <button
              key={a.to}
              onClick={() => navigate(a.to)}
              className={`flex items-center gap-3 p-4 rounded-xl border border-transparent text-left transition-colors ${a.color}`}
            >
              <a.icon size={20} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{a.label}</p>
                <p className="text-xs opacity-75">{a.sublabel}</p>
              </div>
              <ArrowRight size={14} className="opacity-50" />
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Today's shifts */}
        <div className="card">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="section-title">Today — {format(today, 'EEEE, MMM d')}</h2>
            <Clock size={18} className="text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {todayShifts.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-8">No shifts scheduled today</p>
            ) : (
              todayShifts.map((shift) => (
                <div key={shift.id} className="flex items-center gap-3 px-5 py-3">
                  <div
                    className="w-2 h-8 rounded-full shrink-0"
                    style={{ backgroundColor: shift.worker_type_color ?? '#6366f1' }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{shift.title}</p>
                    <p className="text-xs text-slate-500">
                      {shift.start_time.slice(0, 5)} – {shift.end_time.slice(0, 5)}
                      {shift.assigned_worker_name && ` • ${shift.assigned_worker_name}`}
                    </p>
                  </div>
                  <StatusBadge status={shift.status} />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Pending time-off */}
        <div className="card">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="section-title">Pending Time Off</h2>
            <span className="badge bg-amber-100 text-amber-700">{timeOffRequests.length}</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {timeOffRequests.length === 0 ? (
              <div className="flex items-center gap-2 px-5 py-8 text-slate-400 justify-center">
                <CheckCircle size={18} />
                <span className="text-sm">All caught up!</span>
              </div>
            ) : (
              timeOffRequests.map((req) => (
                <div key={req.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">{req.worker_name}</p>
                    <p className="text-xs text-slate-500">
                      {format(new Date(req.start_date), 'MMM d')} – {format(new Date(req.end_date), 'MMM d')}
                      {req.reason && ` — ${req.reason}`}
                    </p>
                  </div>
                  <StatusBadge status={req.status} />
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Recent Call-Outs */}
      {callOuts.length > 0 && (
        <div className="card border-l-4 border-l-red-400">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <PhoneOff size={16} className="text-red-500" />
            <h2 className="section-title">Recent Call-Outs</h2>
            <span className="badge bg-red-100 text-red-700 ml-auto">{callOuts.length} this week</span>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {callOuts.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                <div className="w-2 h-8 rounded-full bg-red-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {(s as any).original_worker_name ?? 'Worker'} — {s.title}
                  </p>
                  <p className="text-xs text-slate-500">
                    {format(new Date(s.date + 'T00:00:00'), 'EEE, MMM d')} • {s.call_out_reason ?? 'Sick'}
                    {s.called_out_at && ` • ${formatDistanceToNow(new Date(s.called_out_at), { addSuffix: true })}`}
                  </p>
                </div>
                <StatusBadge status={s.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* News Feed */}
      {newsPosts.length > 0 && (
        <div className="card">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="section-title">News Feed</h2>
            <button onClick={() => navigate('/manager/news')} className="text-xs text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1">
              View All <ArrowRight size={12} />
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {newsPosts.slice(0, 5).map((post) => (
              <div key={post.id} className={`px-5 py-3 ${post.is_pinned ? 'bg-amber-50/50' : ''}`}>
                <div className="flex items-center gap-2 mb-0.5">
                  {post.is_pinned && <Pin size={12} className="text-amber-500" />}
                  <p className="text-sm font-medium text-slate-900 truncate">{post.title}</p>
                </div>
                <p className="text-xs text-slate-500 line-clamp-2">{post.body}</p>
                <p className="text-xs text-slate-400 mt-1">{post.author_name} · {format(new Date(post.created_at), 'MMM d')}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
