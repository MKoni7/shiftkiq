import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, addDays } from 'date-fns'
import { BarChart3, TrendingUp, DollarSign, Users, Calendar } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { usersApi } from '../../api/users'
import { getMondayOfWeek, toISODateString } from '../../lib/utils'
import StatCard from '../../components/common/StatCard'
import { PageLoader } from '../../components/common/LoadingSpinner'

export default function Reports() {
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()))
  const weekEnd = addDays(weekStart, 6)

  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ['shifts', toISODateString(weekStart)],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(weekStart), week_end: toISODateString(weekEnd) }),
  })

  const { data: users = [] } = useQuery({ queryKey: ['users'], queryFn: usersApi.list })

  if (isLoading) return <PageLoader />

  const workers = users.filter((u) => u.role === 'worker' && u.is_active)
  const assigned = shifts.filter((s) => s.assigned_to)
  const coverage = shifts.length ? Math.round((assigned.length / shifts.length) * 100) : 0

  // Cost estimate (with overtime split)
  const costByWorker: Record<string, { name: string; hours: number; regularHours: number; overtimeHours: number; cost: number; overtimeCost: number; maxHours: number }> = {}
  assigned.forEach((s) => {
    if (!s.assigned_to || !s.assigned_worker_name) return
    if (!costByWorker[s.assigned_to]) {
      const worker = workers.find((w) => w.id === s.assigned_to)
      costByWorker[s.assigned_to] = { name: s.assigned_worker_name, hours: 0, regularHours: 0, overtimeHours: 0, cost: 0, overtimeCost: 0, maxHours: worker?.max_hours_per_week ?? 40 }
    }
    costByWorker[s.assigned_to].hours += s.duration_hours
  })
  // Second pass: compute regular vs OT per worker
  Object.entries(costByWorker).forEach(([wid, entry]) => {
    const worker = workers.find((w) => w.id === wid)
    entry.regularHours = Math.min(entry.hours, entry.maxHours)
    entry.overtimeHours = Math.max(0, entry.hours - entry.maxHours)
    if (worker?.hourly_rate) {
      const multiplier = worker.overtime_multiplier ?? 1.5
      entry.cost = entry.regularHours * worker.hourly_rate + entry.overtimeHours * worker.hourly_rate * multiplier
      entry.overtimeCost = entry.overtimeHours * worker.hourly_rate * multiplier
    }
  })
  const totalCost = Object.values(costByWorker).reduce((acc, w) => acc + w.cost, 0)
  const totalHours = Object.values(costByWorker).reduce((acc, w) => acc + w.hours, 0)
  const totalOvertimeHours = Object.values(costByWorker).reduce((acc, w) => acc + w.overtimeHours, 0)
  const totalOvertimeCost = Object.values(costByWorker).reduce((acc, w) => acc + w.overtimeCost, 0)

  // Shifts by type
  const byType: Record<string, number> = {}
  shifts.forEach((s) => { if (s.worker_type_name) byType[s.worker_type_name] = (byType[s.worker_type_name] ?? 0) + 1 })

  return (
    <div className="space-y-6">
      {/* Week picker */}
      <div className="flex items-center gap-4">
        <div>
          <label className="label">Week starting</label>
          <input
            type="date"
            className="input w-44"
            value={toISODateString(weekStart)}
            onChange={(e) => setWeekStart(new Date(e.target.value + 'T00:00:00'))}
          />
        </div>
        <p className="text-sm text-slate-500 mt-5">{format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}</p>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <StatCard title="Coverage" value={`${coverage}%`} subtitle={`${assigned.length}/${shifts.length} shifts`} icon={<TrendingUp size={22} />} color={coverage >= 80 ? 'bg-green-50 text-green-600' : 'bg-amber-50 text-amber-600'} />
        <StatCard title="Total Shifts" value={shifts.length} subtitle={`${shifts.filter((s) => s.is_open_for_pickup).length} open for pickup`} icon={<Calendar size={22} />} />
        <StatCard title="Est. Labour Cost" value={totalCost > 0 ? `$${totalCost.toFixed(0)}` : '—'} subtitle={totalOvertimeCost > 0 ? `incl. $${totalOvertimeCost.toFixed(0)} overtime` : 'Based on hourly rates'} icon={<DollarSign size={22} />} color="bg-emerald-50 text-emerald-600" />
        <StatCard title="Total Hours" value={`${totalHours.toFixed(1)}h`} subtitle={`across ${workers.length} workers`} icon={<Users size={22} />} color="bg-purple-50 text-purple-600" />
        <StatCard title="Overtime" value={totalOvertimeHours > 0 ? `${totalOvertimeHours.toFixed(1)}h` : '0h'} subtitle={totalOvertimeHours > 0 ? `${Object.values(costByWorker).filter(w => w.overtimeHours > 0).length} worker(s)` : 'No overtime this week'} icon={<BarChart3 size={22} />} color={totalOvertimeHours > 0 ? 'bg-red-50 text-red-600' : 'bg-slate-50 text-slate-500'} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Worker hours */}
        <div className="card p-5">
          <h3 className="section-title mb-4">Hours per Worker</h3>
          {Object.values(costByWorker).length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-6">No assigned shifts yet</p>
          ) : (
            <div className="space-y-3">
              {Object.values(costByWorker)
                .sort((a, b) => b.hours - a.hours)
                .map((w) => (
                  <div key={w.name}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-slate-700">
                        {w.name}
                        {w.overtimeHours > 0 && <span className="ml-1.5 text-xs font-semibold text-red-500">+{w.overtimeHours.toFixed(1)}h OT</span>}
                      </span>
                      <span className="text-slate-500">{w.hours.toFixed(1)}h {w.cost > 0 && `• $${w.cost.toFixed(0)}`}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2 flex overflow-hidden">
                      <div
                        className="bg-brand-500 h-2"
                        style={{ width: `${Math.min(100, (w.regularHours / w.maxHours) * 100)}%` }}
                      />
                      {w.overtimeHours > 0 && (
                        <div
                          className="bg-red-400 h-2"
                          style={{ width: `${Math.min(50, (w.overtimeHours / w.maxHours) * 100)}%` }}
                        />
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>

        {/* Shifts by type */}
        <div className="card p-5">
          <h3 className="section-title mb-4">Shifts by Worker Type</h3>
          {Object.keys(byType).length === 0 ? (
            <p className="text-slate-400 text-sm text-center py-6">No shifts this week</p>
          ) : (
            <div className="space-y-3">
              {Object.entries(byType)
                .sort(([, a], [, b]) => b - a)
                .map(([type, count]) => (
                  <div key={type} className="flex items-center gap-3">
                    <span className="text-sm text-slate-700 w-32 truncate">{type}</span>
                    <div className="flex-1 bg-slate-100 rounded-full h-3">
                      <div
                        className="bg-indigo-400 h-3 rounded-full"
                        style={{ width: `${(count / shifts.length) * 100}%` }}
                      />
                    </div>
                    <span className="text-sm font-semibold text-slate-700 w-6 text-right">{count}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
