import { useState, useMemo } from 'react'
import { useQuery, useMutation } from '@tanstack/react-query'
import { Cpu, Play, CheckCircle, AlertTriangle, Users, ChevronDown, ChevronRight, UserCheck, UserX, MapPin, Clock } from 'lucide-react'
import { format, addDays, parse } from 'date-fns'
import { algorithmApi, scheduleApi } from '../../api/schedule'
import { getMondayOfWeek, toISODateString } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import type { AlgorithmResult } from '../../types'
import { showErrorToast, showToast } from '../../lib/toast'

const ALGO_ICONS: Record<string, string> = {
  basic: '',
  balanced_hours: '',
  seniority: '',
  min_cost: '',
}

export default function AlgorithmPanel() {
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()))
  const [selectedAlgo, setSelectedAlgo] = useState<string>('')
  const [allowOvertime, setAllowOvertime] = useState(false)
  const [allowSameDayDouble, setAllowSameDayDouble] = useState(false)
  const [budgetEnabled, setBudgetEnabled] = useState(false)
  const [budgetLimit, setBudgetLimit] = useState('')
  const [result, setResult] = useState<AlgorithmResult | null>(null)

  const { data: algorithms = [], isLoading: loadingAlgos } = useQuery({
    queryKey: ['algorithms'],
    queryFn: algorithmApi.listAlgorithms,
  })

  const runMut = useMutation({
    mutationFn: algorithmApi.run,
    onSuccess: (data) => {
      setResult(data)
      showToast(`Schedule generated! ${data.stats.coverage_pct}% coverage`)
    },
    onError: () => showErrorToast('Algorithm failed. Do you have shifts and workers set up?'),
  })

  const publishMut = useMutation({
    mutationFn: (id: string) => scheduleApi.publish(id),
    onSuccess: () => showToast('Schedule published! Workers have been notified.'),
    onError: () => showErrorToast('Failed to publish'),
  })

  const templateMut = useMutation({
    mutationFn: algorithmApi.generateFromTemplates,
    onSuccess: (d) => showToast(`${d.shifts_created} shifts generated from templates`),
    onError: () => showErrorToast('No templates found — create templates first'),
  })

  const handleRun = () => {
    if (!selectedAlgo) { showErrorToast('Select an algorithm first'); return }
    const params: Record<string, unknown> = {
      allow_overtime: allowOvertime,
      allow_same_day_double: allowSameDayDouble,
    }
    if (budgetEnabled && budgetLimit) {
      const parsed = parseFloat(budgetLimit)
      if (parsed > 0) params.budget_limit = parsed
    }
    runMut.mutate({
      week_start: toISODateString(weekStart),
      algorithm: selectedAlgo,
      params,
    })
  }

  if (loadingAlgos) return <PageLoader />

  const weekEnd = addDays(weekStart, 6)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">AI Scheduler</h1>
        <p className="text-slate-500 text-sm mt-1">
          Choose an algorithm and let Shiftkiq automatically fill your roster.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Config panel */}
        <div className="lg:col-span-2 space-y-4">
          <div className="card p-5 space-y-4">
            <h2 className="section-title">Configuration</h2>

            {/* Week selector */}
            <div>
              <label className="label">Week starting</label>
              <input
                type="date"
                className="input"
                value={toISODateString(weekStart)}
                onChange={(e) => setWeekStart(new Date(e.target.value + 'T00:00:00'))}
              />
              <p className="text-xs text-slate-400 mt-1">{format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}</p>
            </div>

            {/* Algorithm selector */}
            <div>
              <label className="label">Algorithm</label>
              <div className="space-y-2">
                {algorithms.map((algo) => (
                  <label
                    key={algo.key}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${selectedAlgo === algo.key ? 'border-brand-500 bg-brand-50' : 'border-slate-200 hover:border-slate-300'}`}
                  >
                    <input
                      type="radio"
                      name="algorithm"
                      value={algo.key}
                      checked={selectedAlgo === algo.key}
                      onChange={() => setSelectedAlgo(algo.key)}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="text-sm font-medium text-slate-800">
                        {algo.key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{algo.description}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Params */}
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={allowOvertime} onChange={(e) => setAllowOvertime(e.target.checked)} className="accent-brand-600" />
              <span className="text-sm text-slate-700">Allow overtime assignments</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={allowSameDayDouble} onChange={(e) => setAllowSameDayDouble(e.target.checked)} className="accent-brand-600" />
              <span className="text-sm text-slate-700">Let the same employee work two shifts in the same day</span>
            </label>

            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={budgetEnabled} onChange={(e) => setBudgetEnabled(e.target.checked)} className="accent-brand-600" />
                <span className="text-sm text-slate-700">Set weekly budget limit</span>
              </label>
              {budgetEnabled && (
                <div className="relative flex items-center">
                  <span className="absolute left-3 text-slate-400 text-sm leading-none">$</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    placeholder="e.g. 5000"
                    value={budgetLimit}
                    onChange={(e) => setBudgetLimit(e.target.value)}
                    className="input pl-7"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleRun}
                disabled={runMut.isPending || !selectedAlgo}
                className="btn-primary flex-1 justify-center"
              >
                <Play size={16} />
                {runMut.isPending ? 'Running…' : 'Run Algorithm'}
              </button>
            </div>

            <button
              onClick={() => templateMut.mutate(toISODateString(weekStart))}
              disabled={templateMut.isPending}
              className="btn-secondary w-full justify-center text-xs"
            >
              {templateMut.isPending ? 'Generating…' : 'Generate shifts from templates first'}
            </button>
          </div>
        </div>

        {/* Results panel */}
        <div className="lg:col-span-3">
          {!result ? (
            <div className="card p-8 flex flex-col items-center justify-center text-center h-full min-h-64">
              <Cpu size={40} className="text-slate-300 mb-3" />
              <p className="text-slate-500 font-medium">No results yet</p>
              <p className="text-slate-400 text-sm mt-1">Configure and run an algorithm to see the schedule</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="card p-3 text-center">
                  <p className="text-xl font-bold text-brand-600">{result.stats.coverage_pct}%</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Coverage</p>
                </div>
                <div className="card p-3 text-center">
                  <p className="text-xl font-bold text-green-600">
                    {result.stats.filled_shifts}/{result.stats.total_shifts}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Slots filled</p>
                </div>
                <div className="card p-3 text-center">
                  <p className="text-xl font-bold text-slate-700">
                    ${result.stats.estimated_cost.toFixed(0)}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Est. cost
                    {result.stats.overtime_cost > 0 && (
                      <span className="block text-red-500 text-[9px]">+${result.stats.overtime_cost.toFixed(0)} OT</span>
                    )}
                  </p>
                </div>
                <div className="card p-3 text-center">
                  {result.stats.overtime_hours > 0 ? (
                    <>
                      <p className="text-xl font-bold text-red-600">{result.stats.overtime_hours}h</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">Overtime</p>
                    </>
                  ) : (
                    <>
                      <p className="text-xl font-bold text-amber-600">{result.stats.unassigned_shifts}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">Unassigned shifts</p>
                    </>
                  )}
                </div>
              </div>

              {/* Warnings */}
              {result.stats.warnings.length > 0 && (
                <div className="card p-3 bg-amber-50 border-amber-200">
                  <div className="flex items-center gap-2 mb-1.5">
                    <AlertTriangle size={14} className="text-amber-600" />
                    <p className="text-xs font-semibold text-amber-800">Warnings</p>
                  </div>
                  <ul className="text-xs text-amber-700 space-y-0.5">
                    {result.stats.warnings.map((w, i) => <li key={i}>• {w}</li>)}
                  </ul>
                </div>
              )}

              {/* Schedule Preview — grouped by day */}
              <SchedulePreview result={result} />

              {/* Hours distribution */}
              {Object.keys(result.stats.hours_distribution).length > 0 && (
                <div className="card p-4">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                    <Users size={15} /> Hours distribution
                  </h3>
                  <div className="space-y-2">
                    {Object.entries(result.stats.hours_distribution)
                      .sort(([, a], [, b]) => b - a)
                      .map(([name, hours]) => (
                        <div key={name} className="flex items-center gap-2">
                          <span className="text-xs text-slate-600 w-32 truncate">{name}</span>
                          <div className="flex-1 bg-slate-100 rounded-full h-2">
                            <div
                              className="bg-brand-500 h-2 rounded-full"
                              style={{ width: `${Math.min(100, (hours / 40) * 100)}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-slate-700 w-10 text-right">{hours}h</span>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => publishMut.mutate(result.schedule_id)}
                disabled={publishMut.isPending}
                className="btn-primary w-full justify-center"
              >
                {publishMut.isPending ? 'Publishing…' : 'Publish Schedule to Workers'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Schedule Preview Component ──────────────────────────────────────────────

function SchedulePreview({ result }: { result: AlgorithmResult }) {
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({})
  const [expandedShifts, setExpandedShifts] = useState<Record<string, boolean>>({})

  // Group shifts by date
  const shiftsByDay = useMemo(() => {
    const grouped: Record<string, typeof result.shift_preview> = {}
    for (const shift of result.shift_preview) {
      grouped[shift.date] = grouped[shift.date] || []
      grouped[shift.date].push(shift)
    }
    // Sort shifts within each day by start_time
    for (const date of Object.keys(grouped)) {
      grouped[date].sort((a, b) => a.start_time.localeCompare(b.start_time))
    }
    return grouped
  }, [result.shift_preview])

  const sortedDates = Object.keys(shiftsByDay).sort((a, b) => a.localeCompare(b))

  const toggleDay = (date: string) => {
    setExpandedDays(prev => ({ ...prev, [date]: !prev[date] }))
  }

  const toggleShift = (shiftId: string) => {
    setExpandedShifts(prev => ({ ...prev, [shiftId]: !prev[shiftId] }))
  }

  if (sortedDates.length === 0) {
    return (
      <div className="card p-6 text-center">
        <p className="text-sm text-slate-400">No shifts found for this week</p>
      </div>
    )
  }

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700">Schedule Preview</h3>
        <span className="text-xs text-slate-400">
          {result.shift_preview.length} shifts · {result.stats.filled_shifts}/{result.stats.total_shifts} slots
        </span>
      </div>
      <div className="divide-y divide-slate-100">
        {sortedDates.map(date => {
          const dayShifts = shiftsByDay[date]
          const day = parse(date, 'yyyy-MM-dd', new Date())
          const dayLabel = format(day, 'EEE MMM d')
          const isExpanded = expandedDays[date] ?? true
          const dayFilledSlots = dayShifts.reduce((sum, s) => sum + s.assigned_count, 0)
          const dayTotalSlots = dayShifts.reduce((sum, s) => sum + s.required_count, 0)
          const dayCoverage = dayTotalSlots > 0 ? Math.round((dayFilledSlots / dayTotalSlots) * 100) : 0

          return (
            <div key={date}>
              {/* Day header */}
              <button
                onClick={() => toggleDay(date)}
                className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50/50 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-2">
                  {isExpanded ? <ChevronDown size={14} className="text-slate-400" /> : <ChevronRight size={14} className="text-slate-400" />}
                  <span className="text-xs font-semibold text-slate-700">{dayLabel}</span>
                  <span className="text-[10px] text-slate-400">{dayShifts.length} shifts</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-16 bg-slate-200 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full ${dayCoverage === 100 ? 'bg-green-500' : dayCoverage >= 50 ? 'bg-amber-500' : 'bg-red-500'}`}
                      style={{ width: `${dayCoverage}%` }}
                    />
                  </div>
                  <span className={`text-[10px] font-medium ${dayCoverage === 100 ? 'text-green-600' : dayCoverage >= 50 ? 'text-amber-600' : 'text-red-600'}`}>
                    {dayFilledSlots}/{dayTotalSlots}
                  </span>
                </div>
              </button>

              {/* Shifts for this day */}
              {isExpanded && (
                <div>
                  {dayShifts.map(shift => {
                    const isExpanded = expandedShifts[shift.shift_id]
                    const coveragePct = shift.required_count > 0 ? (shift.assigned_count / shift.required_count) * 100 : 0
                    const isFullyCovered = shift.fully_covered
                    const isUnderstaffed = !isFullyCovered && shift.assigned_count > 0
                    const isUnassigned = shift.assigned_count === 0

                    return (
                      <div key={shift.shift_id} className="border-l-2 border-transparent hover:border-slate-200">
                        {/* Shift row */}
                        <button
                          onClick={() => toggleShift(shift.shift_id)}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 transition-colors ${
                            isUnassigned ? 'bg-red-50/50' : isUnderstaffed ? 'bg-amber-50/30' : ''
                          }`}
                        >
                          {/* Coverage indicator */}
                          <div className={`shrink-0 ${isFullyCovered ? 'text-green-500' : isUnderstaffed ? 'text-amber-500' : 'text-red-500'}`}>
                            {isFullyCovered ? <UserCheck size={15} /> : <UserX size={15} />}
                          </div>

                          {/* Time + title */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-medium text-slate-800 truncate">{shift.title}</span>
                              {shift.worker_type_name && (
                                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
                                  {shift.worker_type_name}{shift.required_count > 1 ? ` ×${shift.required_count}` : ''}
                                </span>
                              )}
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {shift.start_time} – {shift.end_time}
                              </span>
                              {shift.location && (
                                <span className="text-[10px] text-slate-300 shrink-0 flex items-center gap-0.5">
                                  <MapPin size={9} /> {shift.location}
                                </span>
                              )}
                            </div>
                            {/* Slot bar */}
                            <div className="flex items-center gap-2 mt-1">
                              <div className="flex-1 max-w-[120px] bg-slate-100 rounded-full h-1.5">
                                <div
                                  className={`h-1.5 rounded-full transition-all ${
                                    isFullyCovered ? 'bg-green-500' : isUnderstaffed ? 'bg-amber-500' : 'bg-red-400'
                                  }`}
                                  style={{ width: `${Math.min(100, coveragePct)}%` }}
                                />
                              </div>
                              <span className={`text-[10px] font-medium shrink-0 ${
                                isFullyCovered ? 'text-green-600' : isUnderstaffed ? 'text-amber-600' : 'text-red-500'
                              }`}>
                                {shift.assigned_count}/{shift.required_count} slots
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">{shift.hours}h</span>
                            </div>
                          </div>

                          {/* Assigned workers preview */}
                          <div className="shrink-0 text-right">
                            {shift.worker_names.length > 0 ? (
                              <div className="flex -space-x-1.5">
                                {shift.worker_names.slice(0, 3).map((name, i) => (
                                  <div
                                    key={i}
                                    className="w-5 h-5 rounded-full bg-brand-100 border border-white flex items-center justify-center"
                                    title={name}
                                  >
                                    <span className="text-[8px] font-bold text-brand-700">
                                      {name.charAt(0)}
                                    </span>
                                  </div>
                                ))}
                              {shift.worker_names.length > 3 && (
                                <div className="w-5 h-5 rounded-full bg-slate-100 border border-white flex items-center justify-center">
                                  <span className="text-[8px] font-medium text-slate-500">+{shift.worker_names.length - 3}</span>
                                </div>
                              )}
                              </div>
                            ) : (
                              <span className="text-[10px] text-red-400 font-medium">OPEN</span>
                            )}
                          </div>

                          {isExpanded ? <ChevronDown size={12} className="text-slate-300 shrink-0" /> : <ChevronRight size={12} className="text-slate-300 shrink-0" />}
                        </button>

                        {/* Expanded shift detail */}
                        {isExpanded && (
                          <div className="px-4 pb-2 pl-12">
                            <div className="bg-slate-50 rounded-lg p-2.5 space-y-1.5">
                              <div className="flex items-center gap-2 text-xs text-slate-500">
                                <Clock size={11} />
                                <span>{shift.start_time} – {shift.end_time} ({shift.hours}h)</span>
                                {shift.location && (
                                  <>
                                    <MapPin size={11} />
                                    <span>{shift.location}</span>
                                  </>
                                )}
                              </div>
                              {shift.worker_names.length > 0 ? (
                                <div className="space-y-1">
                                  <p className="text-[10px] font-medium text-slate-400 uppercase">Assigned</p>
                                  {shift.worker_names.map((name, i) => (
                                    <div key={i} className="flex items-center gap-1.5">
                                      <CheckCircle size={10} className="text-green-500 shrink-0" />
                                      <span className="text-xs text-slate-700">{name}</span>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs text-red-500 font-medium">No workers assigned — this shift needs {shift.required_count} {shift.required_count === 1 ? 'person' : 'people'}</p>
                              )}
                              {!isFullyCovered && (
                                <div className="bg-amber-50 border border-amber-200 rounded px-2 py-1">
                                  <p className="text-[10px] text-amber-700">
                                    {shift.required_count - shift.assigned_count} slot{shift.required_count - shift.assigned_count > 1 ? 's' : ''} still open
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
