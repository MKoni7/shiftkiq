import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format, addDays } from 'date-fns'
import { Calendar, Clock, CheckCircle, AlertCircle, Pin, ArrowRight, PhoneOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { shiftsApi } from '../../api/shifts'
import { newsApi } from '../../api/news'
import { useAuthStore } from '../../store/authStore'
import { useNotificationStore } from '../../store/notificationStore'
import { getMondayOfWeek, toISODateString, formatTime, getApiError } from '../../lib/utils'
import StatCard from '../../components/common/StatCard'
import AnnouncementBanner from '../../components/common/AnnouncementBanner'
import Badge from '../../components/common/Badge'
import { PageLoader } from '../../components/common/LoadingSpinner'
import toast from 'react-hot-toast'

export default function WorkerDashboard() {
  const { user } = useAuthStore()
  const { notifications, unreadCount } = useNotificationStore()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const [callOutShift, setCallOutShift] = useState<{ id: string; title: string; date: string } | null>(null)
  const [callOutReason, setCallOutReason] = useState('Sick')

  const weekStart = getMondayOfWeek(new Date())
  const weekEnd = addDays(weekStart, 6)

  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ['shifts', toISODateString(weekStart)],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(weekStart), week_end: toISODateString(weekEnd) }),
  })

  const { data: openShifts = [] } = useQuery({
    queryKey: ['shifts-open'],
    queryFn: shiftsApi.listOpen,
  })

  const { data: newsPosts = [] } = useQuery({
    queryKey: ['news'],
    queryFn: newsApi.list,
  })

  const callOutMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => shiftsApi.callOut(id, reason),
    onSuccess: () => {
      toast.success('Call-out submitted — your manager has been notified')
      setCallOutShift(null)
      setCallOutReason('Sick')
      qc.invalidateQueries({ queryKey: ['shifts'] })
    },
    onError: (e) => toast.error(getApiError(e, 'Call-out failed')),
  })

  if (isLoading) return <PageLoader />

  const myShifts = shifts.filter((s) => s.assigned_to === user?.id)
  const today = toISODateString(new Date())
  const todayShifts = myShifts.filter((s) => s.date === today)
  const upcomingShifts = myShifts.filter((s) => s.date > today).slice(0, 5)
  const totalHours = myShifts.reduce((acc, s) => acc + s.duration_hours, 0)

  return (
    <div className="space-y-6">
      <AnnouncementBanner />
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Welcome back, {user?.first_name}!</h2>
        <p className="text-slate-500 text-sm mt-1">{format(new Date(), 'EEEE, MMMM d, yyyy')}</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard title="This Week's Shifts" value={myShifts.length} icon={<Calendar size={22} />} />
        <StatCard title="This Week's Hours" value={`${totalHours.toFixed(1)}h`} icon={<Clock size={22} />} color="bg-purple-50 text-purple-600" />
        <StatCard title="Today's Shifts" value={todayShifts.length} icon={<CheckCircle size={22} />} color="bg-green-50 text-green-600" />
        <StatCard title="Open for Pickup" value={openShifts.length} icon={<AlertCircle size={22} />} color="bg-amber-50 text-amber-600" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Today's shifts */}
        <div className="card p-5">
          <h3 className="section-title mb-4">Today's Shifts</h3>
          {todayShifts.length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-6">No shifts today</p>
          ) : (
            <div className="space-y-3">
              {todayShifts.map((shift) => (
                <div key={shift.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                  <div>
                    <p className="font-medium text-slate-800">
                      {formatTime(shift.start_time)} – {formatTime(shift.end_time)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">{shift.worker_type_name}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {shift.status === 'assigned' && (
                      <button
                        onClick={() => setCallOutShift({ id: shift.id, title: shift.title ?? 'Shift', date: shift.date })}
                        className="text-xs text-red-500 hover:text-red-700 font-medium flex items-center gap-1"
                        title="Can't make this shift?"
                      >
                        <PhoneOff size={13} /> Call Out
                      </button>
                    )}
                    <Badge status={shift.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming shifts */}
        <div className="card p-5">
          <h3 className="section-title mb-4">Upcoming Shifts</h3>
          {upcomingShifts.length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-6">No upcoming shifts this week</p>
          ) : (
            <div className="space-y-3">
              {upcomingShifts.map((shift) => (
                <div key={shift.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                  <div>
                    <p className="font-medium text-slate-800">{format(new Date(shift.date + 'T00:00:00'), 'EEE, MMM d')}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {formatTime(shift.start_time)} – {formatTime(shift.end_time)} • {shift.worker_type_name}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    {shift.status === 'assigned' && (
                      <button
                        onClick={() => setCallOutShift({ id: shift.id, title: shift.title ?? 'Shift', date: shift.date })}
                        className="text-xs text-red-500 hover:text-red-700 font-medium flex items-center gap-1"
                      >
                        <PhoneOff size={13} /> Call Out
                      </button>
                    )}
                    <span className="text-sm font-semibold text-slate-600">{shift.duration_hours}h</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* News Feed */}
      {newsPosts.length > 0 && (
        <div className="card p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="section-title">News Feed</h3>
            <button onClick={() => navigate('/worker/news')} className="text-xs text-brand-600 hover:text-brand-700 font-medium flex items-center gap-1">
              View All <ArrowRight size={12} />
            </button>
          </div>
          <div className="space-y-3">
            {newsPosts.slice(0, 3).map((post) => (
              <div key={post.id} className={`p-3 rounded-lg ${post.is_pinned ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-slate-50'}`}>
                <div className="flex items-center gap-2 mb-0.5">
                  {post.is_pinned && <Pin size={12} className="text-amber-500" />}
                  <p className="text-sm font-medium text-slate-800">{post.title}</p>
                </div>
                <p className="text-xs text-slate-500 line-clamp-2">{post.body}</p>
                <p className="text-xs text-slate-400 mt-1">{post.author_name} · {format(new Date(post.created_at), 'MMM d')}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="card p-5">
          <h3 className="section-title mb-4">
            Recent Notifications {unreadCount > 0 && <span className="ml-2 badge bg-brand-100 text-brand-700">{unreadCount} new</span>}
          </h3>
          <div className="space-y-2">
            {notifications.slice(0, 5).map((n) => (
              <div key={n.id} className={`p-3 rounded-lg text-sm ${n.is_read ? 'bg-slate-50 text-slate-500' : 'bg-brand-50 text-slate-700 font-medium'}`}>
                {n.message}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Call-out confirmation modal */}
      {callOutShift && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setCallOutShift(null)}>
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-md mx-4 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <PhoneOff size={20} className="text-red-600" />
              </div>
              <div>
                <h3 className="font-semibold text-slate-800">Call Out of Shift</h3>
                <p className="text-xs text-slate-500">{callOutShift.title} — {format(new Date(callOutShift.date + 'T00:00:00'), 'EEE, MMM d')}</p>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              Your manager will be notified immediately and the shift will be opened for other workers to pick up.
            </p>
            <div>
              <label className="label">Reason</label>
              <select
                value={callOutReason}
                onChange={(e) => setCallOutReason(e.target.value)}
                className="input"
              >
                <option value="Sick">Sick</option>
                <option value="Family emergency">Family emergency</option>
                <option value="Personal emergency">Personal emergency</option>
                <option value="Transportation issue">Transportation issue</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setCallOutShift(null)} className="btn-secondary flex-1 justify-center">
                Cancel
              </button>
              <button
                onClick={() => callOutMut.mutate({ id: callOutShift.id, reason: callOutReason })}
                disabled={callOutMut.isPending}
                className="flex-1 py-2 px-4 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {callOutMut.isPending ? 'Submitting…' : 'Confirm Call-Out'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
