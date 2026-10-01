import { useState, useCallback, useEffect, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format, addDays, addWeeks, addMonths, startOfMonth, endOfMonth, getDay, parse } from 'date-fns'
import { ChevronLeft, ChevronRight, Plus, Trash2, UserX, Copy, Sun, Sunset, Moon, Sparkles, AlertTriangle, CalendarOff, Clock, FileText, Thermometer, Cpu, Play, CheckCircle, Users, ChevronDown, UserCheck, MessageSquareText, MoreHorizontal, Wand2 } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { workerTypesApi } from '../../api/workerTypes'
import { holidaysApi } from '../../api/holidays'
import type { Holiday } from '../../api/holidays'
import { scheduleApi, algorithmApi, errorMessage } from '../../api/schedule'
import AssistantPanel from '../../components/schedule/AssistantPanel'
import ComplianceBadge from '../../components/schedule/ComplianceBadge'
import PeopleRoster from '../../components/schedule/PeopleRoster'
import { getMondayOfWeek, toISODateString, DAY_SHORT, formatTime } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import Badge from '../../components/common/Badge'
import Modal from '../../components/common/Modal'
import toast from 'react-hot-toast'
import { useForm } from 'react-hook-form'
import type { WorkerType, AlgorithmResult } from '../../types'

interface ShiftForm {
  title: string
  start_time: string
  end_time: string
  worker_type_id: string
  location: string
  required_count: number
}

const PRESETS = [
  { label: 'Morning', icon: Sun, start: '06:00', end: '14:00', title: 'Morning Shift' },
  { label: 'Afternoon', icon: Sunset, start: '14:00', end: '22:00', title: 'Afternoon Shift' },
  { label: 'Night', icon: Moon, start: '22:00', end: '06:00', title: 'Night Shift' },
]

export default function ScheduleBuilder() {
  const qc = useQueryClient()
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()))
  const [viewRange, setViewRange] = useState<'1w' | '2w' | '1m'>('1w')
  const [showAdd, setShowAdd] = useState(false)
  const [addDay, setAddDay] = useState<Date | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [manuallyCleared, setManuallyCleared] = useState(false)
  const { register, handleSubmit, reset, setValue } = useForm<ShiftForm>()

  // AI Scheduler state
  const [showAiPanel, setShowAiPanel] = useState(false)
  const [selectedAlgo, setSelectedAlgo] = useState<string>('')
  const [allowOvertime, setAllowOvertime] = useState(false)
  const [allowSameDayDouble, setAllowSameDayDouble] = useState(false)
  const [budgetEnabled, setBudgetEnabled] = useState(false)
  const [budgetLimit, setBudgetLimit] = useState('')
  const [aiResult, setAiResult] = useState<AlgorithmResult | null>(null)
  const [showAssistant, setShowAssistant] = useState(false)
  // "people" = staff-by-day roster (default), "shifts" = the original shift cards
  const [layout, setLayoutState] = useState<'people' | 'shifts'>(() => {
    try { return (localStorage.getItem('schedule-layout') as 'people' | 'shifts') || 'people' } catch { return 'people' }
  })
  const setLayout = (l: 'people' | 'shifts') => {
    setLayoutState(l)
    try { localStorage.setItem('schedule-layout', l) } catch { /* ignore */ }
  }
  const [showMore, setShowMore] = useState(false)
  const [confirmReplacePublished, setConfirmReplacePublished] = useState(false)

  // For month view, compute the month based on weekStart, then pad to full calendar weeks
  const monthDate = viewRange === '1m' ? startOfMonth(weekStart) : weekStart
  const monthStart = viewRange === '1m' ? getMondayOfWeek(monthDate) : weekStart
  const monthEnd = viewRange === '1m' ? (() => {
    const lastDay = endOfMonth(monthDate)
    const dow = getDay(lastDay) // 0=Sun, 1=Mon ...
    // pad to end of week (Sunday)
    return dow === 0 ? lastDay : addDays(lastDay, 7 - dow)
  })() : null

  const rangeStart = viewRange === '1m' ? monthStart : weekStart
  const rangeEnd = viewRange === '1m'
    ? monthEnd!
    : viewRange === '2w'
      ? addDays(weekStart, 13)
      : addDays(weekStart, 6)
  const weekEnd = rangeEnd
  const dayCount = Math.round((rangeEnd.getTime() - rangeStart.getTime()) / 86400000) + 1
  const days = Array.from({ length: dayCount }, (_, i) => addDays(rangeStart, i))
  const currentMonth = viewRange === '1m' ? monthDate.getMonth() : -1

  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ['shifts', toISODateString(rangeStart), toISODateString(rangeEnd)],
    queryFn: () => shiftsApi.list({ week_start: toISODateString(rangeStart), week_end: toISODateString(weekEnd) }),
  })

  const { data: workerTypes = [] } = useQuery({
    queryKey: ['worker-types'],
    queryFn: workerTypesApi.list,
  })

  const { data: algorithms = [] } = useQuery({
    queryKey: ['algorithms'],
    queryFn: algorithmApi.listAlgorithms,
  })
  useEffect(() => {
    if (!selectedAlgo && algorithms.length) {
      setSelectedAlgo((algorithms.find((a) => a.default) ?? algorithms[0]).key)
    }
  }, [algorithms, selectedAlgo])

  // Holiday detection
  const { data: holidays = [] } = useQuery({
    queryKey: ['holidays-check', toISODateString(rangeStart), toISODateString(weekEnd)],
    queryFn: () => holidaysApi.check(toISODateString(rangeStart), toISODateString(weekEnd)),
  })
  const [dismissedHolidays, setDismissedHolidays] = useState<Set<string>>(new Set())
  const [holidayAction, setHolidayAction] = useState<Holiday | null>(null)
  const [closedDates, setClosedDates] = useState<Set<string>>(new Set())
  const activeHolidays = holidays.filter((h) => !dismissedHolidays.has(h.id))

  const markClosed = useMutation({
    mutationFn: async (h: Holiday) => {
      // Mark as closed in DB and delete all shifts for that date
      await holidaysApi.update(h.id, { is_closed: true, custom_open_time: null, custom_close_time: null })
      const dayShifts = shifts.filter((s) => s.date === h.date)
      for (const s of dayShifts) { try { await shiftsApi.remove(s.id) } catch {} }
    },
    onSuccess: (_, h) => {
      setClosedDates((prev) => new Set(prev).add(h.date))
      qc.invalidateQueries({ queryKey: ['shifts'] })
      qc.invalidateQueries({ queryKey: ['holidays-check'] })
      setHolidayAction(null)
      toast.success(`${h.name} marked as closed`)
    },
  })

  const setCustomHours = useMutation({
    mutationFn: async ({ holiday, open, close }: { holiday: Holiday; open: string; close: string }) => {
      await holidaysApi.update(holiday.id, { is_closed: false, custom_open_time: open, custom_close_time: close })
    },
    onSuccess: (_, { holiday, open, close }) => {
      qc.invalidateQueries({ queryKey: ['holidays-check'] })
      setHolidayAction(null)
      toast.success(`${holiday.name}: custom hours ${open} – ${close}`)
    },
  })

  const createMut = useMutation({
    mutationFn: shiftsApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); toast.success('Shift added'); setShowAdd(false); reset() },
    onError: () => toast.error('Failed to create shift'),
  })

  const templateMut = useMutation({
    mutationFn: algorithmApi.generateFromTemplates,
    onSuccess: (d) => {
      setManuallyCleared(true)
      qc.invalidateQueries({ queryKey: ['shifts'] })
      toast.success(`${d.shifts_created} shifts generated from templates`)
    },
    onError: () => toast.error('No templates found — create templates first'),
  })

  const runAlgoMut = useMutation({
    mutationFn: algorithmApi.run,
    onSuccess: (data) => {
      setAiResult(data)
      setShowAiPanel(false)
      setConfirmReplacePublished(false)
      qc.invalidateQueries({ queryKey: ['shifts'] })
      qc.invalidateQueries({ queryKey: ['compliance'] })
      toast.success(`Schedule built — ${data.stats.coverage_pct}% of open spots filled`)
    },
    onError: (e: unknown) => {
      if ((e as { response?: { status?: number } })?.response?.status === 409) {
        setConfirmReplacePublished(true)
        return
      }
      toast.error(errorMessage(e, 'Could not build the schedule — do you have shift templates and staff set up?'))
    },
  })

  const publishMut = useMutation({
    mutationFn: (id: string) => scheduleApi.publish(id),
    onSuccess: () => toast.success('Schedule published! Workers have been notified.'),
    onError: () => toast.error('Failed to publish'),
  })

  const handleRunAI = async (replacePublished = false) => {
    if (!selectedAlgo) { toast.error('Select an algorithm first'); return }
    const params: Record<string, unknown> = {
      allow_overtime: allowOvertime,
      allow_same_day_double: allowSameDayDouble,
    }
    if (budgetEnabled && budgetLimit) {
      const parsed = parseFloat(budgetLimit)
      if (parsed > 0) params.budget_limit = parsed
    }
    runAlgoMut.mutate({ week_start: toISODateString(weekStart), algorithm: selectedAlgo, params, replace_published: replacePublished })
  }

  // One "Copy last week" button: fills an empty week from the most recent week,
  // or updates this week's shifts to match last week's.
  const handleCopyLastWeek = () => {
    if (shifts.length === 0) handlePropagateWeek()
    else copyPrevWeek()
  }

  const deleteWeekMut = useMutation({
    mutationFn: () => shiftsApi.deleteWeek({ week_start: toISODateString(rangeStart), week_end: toISODateString(weekEnd) }),
    onSuccess: (d) => {
      setManuallyCleared(true)
      qc.invalidateQueries({ queryKey: ['shifts'] })
      toast.success(`Deleted ${d.deleted} shift${d.deleted !== 1 ? 's' : ''}`)
      setShowDeleteConfirm(false)
    },
    onError: () => toast.error('Failed to delete shifts'),
  })

  const deleteMut = useMutation({
    mutationFn: shiftsApi.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); toast.success('Shift removed') },
  })

  const unassignMut = useMutation({
    mutationFn: (id: string) => shiftsApi.openForPickup(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); toast.success('Shift opened for pickup') },
  })

  const sickCallMut = useMutation({
    mutationFn: (id: string) => shiftsApi.sickCall(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); toast.success('Sick call logged — workers notified') },
  })

  const navStep = viewRange === '1m' ? 'month' : viewRange === '2w' ? 14 : 7
  const prevWeek = () => { setAutoPropSource(null); setWeekStart((d) => navStep === 'month' ? addMonths(getMondayOfWeek(addMonths(d, -1)), 0) : addDays(d, -(navStep as number))) }
  const nextWeek = () => { setAutoPropSource(null); setWeekStart((d) => navStep === 'month' ? addMonths(getMondayOfWeek(addMonths(d, 1)), 0) : addDays(d, navStep as number)) }

  const onAddShift = (day: Date) => { setAddDay(day); setShowAdd(true); reset() }

  const applyPreset = (preset: typeof PRESETS[0]) => {
    setValue('title', preset.title)
    setValue('start_time', preset.start)
    setValue('end_time', preset.end)
    if (workerTypes.length === 1) setValue('worker_type_id', workerTypes[0].id)
  }

  const onSubmit = (data: ShiftForm) => {
    createMut.mutate({
      ...data,
      required_count: data.required_count ?? 1,
      date: toISODateString(addDay!),
    } as Parameters<typeof shiftsApi.create>[0])
  }

  // Copy all shifts from one day to another
  const copyDay = useCallback(async (sourceDate: string, targetDate: string) => {
    const dayShifts = shifts.filter((s) => s.date === sourceDate)
    if (dayShifts.length === 0) { toast.error('No shifts to copy'); return }
    const targetShifts = shifts.filter((s) => s.date === targetDate)
    let created = 0, updated = 0
    for (const s of dayShifts) {
      try {
        const existing = targetShifts.find(
          (t) => t.title === s.title && t.start_time === s.start_time && t.end_time === s.end_time
        )
        if (existing) {
          await shiftsApi.update(existing.id, { required_count: s.required_count, location: s.location ?? '' })
          updated++
        } else {
          await shiftsApi.create({
            title: s.title,
            date: targetDate,
            start_time: s.start_time,
            end_time: s.end_time,
            worker_type_id: s.worker_type_id,
            location: s.location ?? '',
            required_count: s.required_count,
          } as Parameters<typeof shiftsApi.create>[0])
          created++
        }
      } catch { /* skip */ }
    }
    qc.invalidateQueries({ queryKey: ['shifts'] })
    const parts = [created > 0 && `${created} created`, updated > 0 && `${updated} updated`].filter(Boolean).join(', ')
    toast.success(`Copied ${dayShifts.length} shift${dayShifts.length !== 1 ? 's' : ''} (${parts})`)
  }, [shifts, qc])

  // Copy previous week's shifts to current week
  const copyPrevWeek = useCallback(async () => {
    const prevStart = addDays(weekStart, -7)
    const prevEnd = addDays(prevStart, 6)
    const prevShifts = await shiftsApi.list({ week_start: toISODateString(prevStart), week_end: toISODateString(prevEnd) })
    if (prevShifts.length === 0) { toast.error('No shifts last week to copy'); return }
    // load current week's shifts for upsert matching
    const curShifts = await shiftsApi.list({ week_start: toISODateString(weekStart), week_end: toISODateString(addDays(weekStart, 6)) })
    let created = 0, updated = 0
    for (const s of prevShifts) {
      const oldDate = new Date(s.date + 'T00:00:00')
      const dayOffset = Math.round((oldDate.getTime() - prevStart.getTime()) / (86400000))
      const newDate = addDays(weekStart, dayOffset)
      const newDateStr = toISODateString(newDate)
      try {
        const existing = curShifts.find(
          (t) => t.date === newDateStr && t.title === s.title && t.start_time === s.start_time && t.end_time === s.end_time
        )
        if (existing) {
          await shiftsApi.update(existing.id, { required_count: s.required_count, location: s.location ?? '' })
          updated++
        } else {
          await shiftsApi.create({
            title: s.title,
            date: newDateStr,
            start_time: s.start_time,
            end_time: s.end_time,
            worker_type_id: s.worker_type_id,
            location: s.location ?? '',
            required_count: s.required_count,
          } as Parameters<typeof shiftsApi.create>[0])
          created++
        }
      } catch { /* skip */ }
    }
    qc.invalidateQueries({ queryKey: ['shifts'] })
    const parts = [created > 0 && `${created} created`, updated > 0 && `${updated} updated`].filter(Boolean).join(', ')
    toast.success(`Copied ${prevShifts.length} shift${prevShifts.length !== 1 ? 's' : ''} from last week (${parts})`)
  }, [weekStart, qc])

  // ── Manual propagation: user clicks a button to fill empty weeks ──
  const [autoPropSource, setAutoPropSource] = useState<string | null>(null)

  const handlePropagateWeek = () => {
    const weekKey = toISODateString(weekStart)
    shiftsApi.propagateWeek(weekKey).then((res) => {
      if (res.propagated) {
        setAutoPropSource(res.source_week ?? null)
        qc.invalidateQueries({ queryKey: ['shifts'] })
        toast.success(`Filled ${res.shifts_created} shifts from week of ${res.source_week}`)
      }
    }).catch(() => {
      toast.error('Nothing to propagate — no previous week found')
    })
  }

  if (isLoading) return <PageLoader />

  const shiftsByDay: Record<string, typeof shifts> = {}
  days.forEach((d) => { shiftsByDay[toISODateString(d)] = [] })
  shifts.forEach((s) => { shiftsByDay[s.date]?.push(s) })

  // Group cloned shifts together — shifts sharing a template+date (or same title/time/type)
  // are rendered as a single card showing all assigned workers.
  interface ShiftGroup {
    key: string
    shifts: typeof shifts
    title: string
    start_time: string
    end_time: string
    date: string
    worker_type_id: string
    worker_type_name: string | null
    worker_type_color: string | null
    location: string | null
    required_count: number
    assignedWorkers: string[]
    fullyAssigned: boolean
  }

  function groupDayShifts(dayShifts: typeof shifts): ShiftGroup[] {
    const map = new Map<string, typeof shifts>()
    for (const s of dayShifts) {
      const key = s.template_id
        ? `tmpl:${s.template_id}:${s.date}`
        : `shift:${s.title}:${s.start_time}:${s.end_time}:${s.worker_type_id}:${s.date}`
      const existing = map.get(key) ?? []
      existing.push(s)
      map.set(key, existing)
    }
    return Array.from(map.entries()).map(([key, group]) => {
      const primary = group.reduce((a, b) => (b.required_count > a.required_count ? b : a), group[0])
      const requiredCount = Math.max(primary.required_count, group.length)
      const assignedWorkers = group.map((s) => s.assigned_worker_name).filter(Boolean) as string[]
      return {
        key,
        shifts: group,
        title: primary.title,
        start_time: primary.start_time,
        end_time: primary.end_time,
        date: primary.date,
        worker_type_id: primary.worker_type_id,
        worker_type_name: primary.worker_type_name,
        worker_type_color: primary.worker_type_color,
        location: primary.location,
        required_count: requiredCount,
        assignedWorkers,
        fullyAssigned: assignedWorkers.length >= requiredCount,
      }
    })
  }

  const groupedByDay: Record<string, ShiftGroup[]> = {}
  days.forEach((d) => { groupedByDay[toISODateString(d)] = groupDayShifts(shiftsByDay[toISODateString(d)] ?? []) })

  // Group raw shifts by time slot (start+end) so same-time different-role shifts share one card
  interface RoleGroup { roleKey: string; worker_type_name: string | null; worker_type_color: string | null; required_count: number; shifts: typeof shifts }
  interface TimeSlotGroup { key: string; start_time: string; end_time: string; roleGroups: RoleGroup[] }
  function groupByTimeSlot(dayShifts: typeof shifts): TimeSlotGroup[] {
    const slotMap = new Map<string, typeof shifts>()
    for (const s of dayShifts) {
      const key = `${s.start_time}:${s.end_time}`
      const existing = slotMap.get(key) ?? []
      existing.push(s)
      slotMap.set(key, existing)
    }
    return Array.from(slotMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, group]) => {
        const roleMap = new Map<string, typeof shifts>()
        for (const s of group) {
          const rk = s.worker_type_id ?? `title:${s.title}`
          const existing = roleMap.get(rk) ?? []
          existing.push(s)
          roleMap.set(rk, existing)
        }
        const roleGroups: RoleGroup[] = Array.from(roleMap.values()).map((rs) => {
          const primary = rs.reduce((a, b) => (b.required_count > a.required_count ? b : a), rs[0])
          return {
            roleKey: primary.worker_type_id ?? primary.title,
            worker_type_name: primary.worker_type_name,
            worker_type_color: primary.worker_type_color,
            required_count: Math.max(primary.required_count, rs.length),
            shifts: rs,
          }
        })
        return { key, start_time: group[0].start_time, end_time: group[0].end_time, roleGroups }
      })
  }

  // Workers with 2+ distinct time slots in a given day — keyed by assigned_to id → count
  function workerShiftCounts(dayShifts: typeof shifts): Map<string, number> {
    const m = new Map<string, number>()
    const seen = new Set<string>()
    for (const s of dayShifts) {
      if (!s.assigned_to) continue
      const slotKey = `${s.assigned_to}|${s.start_time}|${s.end_time}`
      if (seen.has(slotKey)) continue
      seen.add(slotKey)
      m.set(s.assigned_to, (m.get(s.assigned_to) ?? 0) + 1)
    }
    return m
  }

  // Spots filled vs spots needed (a "2 × Grill" shift counts as 2 spots)
  const allGroups = Object.values(groupedByDay).flat()
  const spotsNeeded = allGroups.reduce((n, g) => n + g.required_count, 0)
  const spotsFilled = allGroups.reduce((n, g) => n + Math.min(g.assignedWorkers.length, g.required_count), 0)
  const coverage = spotsNeeded ? Math.round((spotsFilled / spotsNeeded) * 100) : 0

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-4">
          <button onClick={prevWeek} className="btn-secondary p-2"><ChevronLeft size={18} /></button>
          <h2 className="font-semibold text-slate-800 text-sm">
            {viewRange === '1m' ? format(monthDate, 'MMMM yyyy') : `${format(weekStart, 'MMM d')} – ${format(weekEnd, 'MMM d, yyyy')}`}
          </h2>
          <button onClick={nextWeek} className="btn-secondary p-2"><ChevronRight size={18} /></button>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
            {(['1w', '2w', '1m'] as const).map((r) => (
              <button
                key={r}
                onClick={() => setViewRange(r)}
                className={`px-2.5 py-1.5 font-medium transition-colors ${
                  viewRange === r ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {r === '1w' ? '1 Week' : r === '2w' ? '2 Weeks' : 'Month'}
              </button>
            ))}
          </div>
          {viewRange !== '1m' && (
            <div className="flex rounded-lg border border-slate-200 overflow-hidden text-xs">
              {(['people', 'shifts'] as const).map((l) => (
                <button
                  key={l}
                  onClick={() => setLayout(l)}
                  className={`px-2.5 py-1.5 font-medium transition-colors ${layout === l ? 'bg-slate-800 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
                >
                  {l === 'people' ? 'By person' : 'By shift'}
                </button>
              ))}
            </div>
          )}
          <span className="text-sm text-slate-500">Filled: <strong className={coverage >= 80 ? 'text-green-600' : 'text-amber-600'}>{coverage}%</strong></span>
          <ComplianceBadge weekStart={toISODateString(weekStart)} />
          <button onClick={handleCopyLastWeek} className="btn-secondary text-xs flex items-center gap-1.5">
            <Copy size={13} /> Copy last week
          </button>
          <div className="relative">
            <button onClick={() => setShowMore((v) => !v)} className="btn-secondary text-xs flex items-center gap-1.5" aria-haspopup="menu">
              <MoreHorizontal size={13} /> More
            </button>
            {showMore && (
              <div className="absolute right-0 mt-1 w-52 z-20 rounded-lg border border-slate-200 bg-white shadow-lg py-1 text-sm" role="menu" onMouseLeave={() => setShowMore(false)}>
                <button
                  onClick={() => { setShowMore(false); templateMut.mutate(toISODateString(weekStart)) }}
                  disabled={templateMut.isPending}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2"
                >
                  <FileText size={13} /> Add empty shifts from templates
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  onClick={() => { setShowMore(false); setShowDeleteConfirm(true) }}
                  disabled={deleteWeekMut.isPending}
                  className="w-full text-left px-3 py-2 hover:bg-red-50 text-red-600 flex items-center gap-2"
                >
                  <Trash2 size={13} /> Delete all shifts this week
                </button>
              </div>
            )}
          </div>
          <button
            onClick={() => { setShowAssistant((v) => !v); setShowAiPanel(false) }}
            className={`text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium transition-colors ${showAssistant ? 'bg-violet-600 text-white border-violet-600' : 'bg-white text-violet-700 border-violet-300 hover:bg-violet-50'}`}
          >
            <MessageSquareText size={13} /> Ask to change
          </button>
          <button
            onClick={() => { setShowAiPanel((v) => !v); setShowAssistant(false); setAiResult(null) }}
            className="btn-primary text-sm flex items-center gap-1.5 px-4 py-2 shadow-sm"
          >
            <Wand2 size={15} /> Build schedule
          </button>
        </div>
      </div>

      {showAssistant && (
        <AssistantPanel weekStart={toISODateString(weekStart)} onClose={() => setShowAssistant(false)} />
      )}

      {confirmReplacePublished && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <AlertTriangle size={16} className="shrink-0 text-amber-500" />
          <span className="flex-1">
            This week is already published. Rebuilding changes shifts your team can already see
            (hand-made shifts, swaps and clocked shifts are kept).
          </span>
          <button className="px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-medium" onClick={() => handleRunAI(true)}>
            Rebuild anyway
          </button>
          <button className="text-amber-500 text-xs" onClick={() => setConfirmReplacePublished(false)}>Cancel</button>
        </div>
      )}

      {/* AI Scheduler Panel */}
      {showAiPanel && (
        <div className="card p-4 border-brand-200 bg-primary-soft space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu size={16} className="text-brand-600" />
              <h2 className="text-sm font-semibold text-slate-800">Build this week’s schedule</h2>
              <span className="text-xs text-slate-500">— from your shift templates and everyone’s availability</span>
            </div>
            <button onClick={() => setShowAiPanel(false)} className="text-slate-400 hover:text-slate-600 text-xs">✕</button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Algorithm picker */}
            <div>
              <label className="label">What matters most?</label>
              <div className="space-y-1.5">
                {algorithms.map((algo) => (
                  <label
                    key={algo.key}
                    className={`flex items-start gap-3 p-2.5 rounded-lg border cursor-pointer transition-colors ${selectedAlgo === algo.key ? 'border-brand-500 bg-white' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                  >
                    <input type="radio" name="algorithm" value={algo.key} checked={selectedAlgo === algo.key} onChange={() => setSelectedAlgo(algo.key)} className="mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-slate-800">{algo.label}{algo.default && <span className="ml-1.5 text-[10px] font-semibold text-brand-600 uppercase">Recommended</span>}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{algo.description}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Options + Run */}
            <div className="space-y-3">
              <label className="label">Options</label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowOvertime} onChange={(e) => setAllowOvertime(e.target.checked)} className="accent-brand-600" />
                <span className="text-sm text-slate-700">Allow going over people’s max hours</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={allowSameDayDouble} onChange={(e) => setAllowSameDayDouble(e.target.checked)} className="accent-brand-600" />
                <span className="text-sm text-slate-700">Let the same employee work two shifts in one day</span>
              </label>
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={budgetEnabled} onChange={(e) => setBudgetEnabled(e.target.checked)} className="accent-brand-600" />
                  <span className="text-sm text-slate-700">Set weekly budget limit</span>
                </label>
                {budgetEnabled && (
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-slate-400 text-sm leading-none">$</span>
                    <input type="number" min={0} step={100} placeholder="e.g. 5000" value={budgetLimit} onChange={(e) => setBudgetLimit(e.target.value)} className="input pl-7" />
                  </div>
                )}
              </div>
              <button
                onClick={() => handleRunAI(false)}
                disabled={runAlgoMut.isPending || !selectedAlgo}
                className="btn-primary w-full justify-center mt-2"
              >
                <Play size={15} />
                {runAlgoMut.isPending ? 'Building…' : 'Build schedule'}
              </button>
              <p className="text-xs text-slate-400 text-center">Hand-made shifts, swaps and clocked shifts are never overwritten. Ontario labour rules are always checked.</p>
            </div>
          </div>
        </div>
      )}

      {/* AI Result Banner */}
      {aiResult && (
        <div className="card border-brand-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 bg-brand-600 text-white">
            <div className="flex items-center gap-2">
              <CheckCircle size={16} />
              <span className="text-sm font-semibold">Schedule built — {aiResult.stats.coverage_pct}% of spots filled · Review below, then publish</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => publishMut.mutate(aiResult.schedule_id)}
                disabled={publishMut.isPending}
                className="px-4 py-1.5 bg-white text-brand-700 text-xs font-semibold rounded-lg hover:bg-brand-50 transition-colors"
              >
                {publishMut.isPending ? 'Publishing…' : 'Publish to Workers'}
              </button>
              <button onClick={() => setAiResult(null)} className="text-brand-200 hover:text-white text-xs">✕</button>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-x divide-slate-100">
            <div className="p-3 text-center">
              <p className="text-lg font-bold text-brand-600">{aiResult.stats.coverage_pct}%</p>
              <p className="text-[10px] text-slate-500">Coverage</p>
            </div>
            <div className="p-3 text-center">
              <p className="text-lg font-bold text-green-600">{aiResult.stats.filled_shifts}/{aiResult.stats.total_shifts}</p>
              <p className="text-[10px] text-slate-500">Slots filled</p>
            </div>
            <div className="p-3 text-center">
              <p className="text-lg font-bold text-slate-700">${aiResult.stats.estimated_cost.toFixed(0)}</p>
              <p className="text-[10px] text-slate-500">Est. cost{aiResult.stats.overtime_cost > 0 && <span className="block text-red-500">+${aiResult.stats.overtime_cost.toFixed(0)} OT</span>}</p>
            </div>
            <div className="p-3 text-center">
              {aiResult.stats.overtime_hours > 0 ? (
                <><p className="text-lg font-bold text-red-600">{aiResult.stats.overtime_hours}h</p><p className="text-[10px] text-slate-500">Overtime</p></>
              ) : (
                <><p className="text-lg font-bold text-amber-600">{aiResult.stats.unassigned_shifts}</p><p className="text-[10px] text-slate-500">Unassigned</p></>
              )}
            </div>
          </div>
          {aiResult.shift_preview.some((p) => p.unfilled_reason) && (
            <div className="px-4 py-2 bg-slate-50 border-t border-slate-100">
              <p className="text-xs font-medium text-slate-600 mb-1">Why some spots are still open</p>
              <ul className="text-xs text-slate-600 space-y-0.5">
                {aiResult.shift_preview.filter((p) => p.unfilled_reason).slice(0, 8).map((p) => (
                  <li key={p.shift_id}><strong>{p.day_of_week.slice(0, 3)} {p.start_time} {p.title}</strong> ({p.worker_type_name}): {p.unfilled_reason}</li>
                ))}
              </ul>
            </div>
          )}
          {aiResult.stats.warnings.length > 0 && (
            <div className="px-4 py-2 bg-amber-50 border-t border-amber-100 flex items-start gap-2">
              <AlertTriangle size={13} className="text-amber-500 mt-0.5 shrink-0" />
              <ul className="text-xs text-amber-700 space-y-0.5">
                {aiResult.stats.warnings.map((w: string, i: number) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Auto-propagation banner */}
      {autoPropSource && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-brand-50 border border-brand-200 text-sm text-brand-700">
          <Sparkles size={14} />
          <span>Shifts auto-filled from week of <strong>{autoPropSource}</strong> — edit as needed.</span>
          <button onClick={() => setAutoPropSource(null)} className="ml-auto text-brand-400 hover:text-brand-600 text-xs">dismiss</button>
        </div>
      )}

      {/* Holiday alerts */}
      {activeHolidays.map((h) => (
        <div key={h.id} className="flex items-center gap-3 px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-800">
          <AlertTriangle size={16} className="shrink-0 text-amber-500" />
          <div className="flex-1">
            <strong>{h.name}</strong> falls on{' '}
            <strong>{format(new Date(h.date + 'T00:00:00'), 'EEEE, MMM d')}</strong>
            {h.is_closed && <span className="ml-2 text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded font-medium">CLOSED</span>}
            {h.custom_open_time && !h.is_closed && (
              <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-medium">
                Custom hours: {h.custom_open_time} – {h.custom_close_time}
              </span>
            )}
          </div>
          <button
            onClick={() => setHolidayAction(h)}
            className="px-3 py-1.5 rounded-md bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 transition-colors"
          >
            Set Hours
          </button>
          <button
            onClick={() => setDismissedHolidays((prev) => new Set(prev).add(h.id))}
            className="text-amber-400 hover:text-amber-600 text-xs"
          >
            dismiss
          </button>
        </div>
      ))}

      {viewRange !== '1m' && layout === 'people' ? (
        <PeopleRoster days={days} shifts={shifts} />
      ) : (
      <>
      {/* Calendar grid — desktop */}
      <div className="card overflow-hidden hidden sm:block">
        {viewRange === '1m' ? (
          /* ── Month view: proper 7-col calendar grid ── */
          <>
            <div className="grid grid-cols-7 border-b border-slate-200">
              {DAY_SHORT.map((d) => (
                <div key={d} className="px-2 py-2.5 text-center text-xs font-semibold text-slate-400 uppercase tracking-wide border-r border-slate-100 last:border-r-0">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {days.map((d, i) => {
                const key = toISODateString(d)
                const dayShifts = shiftsByDay[key] ?? []
                const dayHoliday = holidays.find((h) => h.date === key)
                const isToday = key === toISODateString(new Date())
                const isOutside = d.getMonth() !== currentMonth
                return (
                  <div
                    key={i}
                    className={`border-r border-b border-slate-100 last:border-r-0 p-1.5 min-h-[120px] ${
                      isOutside ? 'bg-slate-50/60' : dayHoliday?.is_closed ? 'bg-red-50' : dayHoliday ? 'bg-amber-50' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full ${
                        isToday ? 'bg-brand-600 text-white' : isOutside ? 'text-slate-300' : 'text-slate-600'
                      }`}>
                        {format(d, 'd')}
                      </span>
                      {!isOutside && (
                        <button
                          onClick={() => onAddShift(d)}
                          className="p-0.5 text-slate-300 hover:text-brand-600 rounded transition-colors"
                          title="Add shift"
                        >
                          <Plus size={12} />
                        </button>
                      )}
                    </div>
                    {dayHoliday && (
                      <p className={`text-[9px] font-medium mb-1 truncate ${dayHoliday.is_closed ? 'text-red-600' : 'text-amber-600'}`}>
                        {dayHoliday.is_closed ? '🔒 Closed' : `🎉 ${dayHoliday.name}`}
                      </p>
                    )}
                    <div className="space-y-0.5">
                      {dayShifts.slice(0, 3).map((shift) => (
                        <div
                          key={shift.id}
                          className="rounded px-1.5 py-0.5 text-[10px] leading-tight border cursor-default group relative"
                          style={{
                            backgroundColor: `${shift.worker_type_color ?? '#6366f1'}15`,
                            borderColor: `${shift.worker_type_color ?? '#6366f1'}40`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-0.5">
                            <span className="font-semibold text-slate-700 truncate">
                              {shift.start_time.slice(0,5)}–{shift.end_time.slice(0,5)}
                            </span>
                            {shift.is_urgent && <Thermometer size={8} className="text-red-500 shrink-0" />}
                            <div className="hidden group-hover:flex gap-0.5 shrink-0">
                              {shift.assigned_to && (
                                <button onClick={() => sickCallMut.mutate(shift.id)} className="text-slate-400 hover:text-red-500" title="Sick call">
                                  <Thermometer size={9} />
                                </button>
                              )}
                              {shift.assigned_to && (
                                <button onClick={() => unassignMut.mutate(shift.id)} className="text-slate-400 hover:text-amber-500" title="Open for pickup">
                                  <UserX size={9} />
                                </button>
                              )}
                              <button onClick={() => deleteMut.mutate(shift.id)} className="text-slate-400 hover:text-red-500">
                                <Trash2 size={9} />
                              </button>
                            </div>
                          </div>
                          {shift.worker_type_name && (
                            <p className="text-[9px] font-medium truncate" style={{ color: shift.worker_type_color ?? '#6366f1' }}>{shift.worker_type_name}</p>
                          )}
                          <p className="text-slate-500 truncate">
                            {shift.assigned_worker_name || <span className="text-amber-600">Unassigned</span>}
                          </p>
                        </div>
                      ))}
                      {dayShifts.length > 3 && (
                        <p className="text-[9px] text-slate-400 font-medium px-1">+{dayShifts.length - 3} more</p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          /* ── Week / 2-week view: horizontal columns ── */
          <>
          <div className="grid border-b border-slate-200" style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(90px, 1fr))` }}>
            {days.map((d, i) => {
              const key = toISODateString(d)
              const dayShifts = shiftsByDay[key] ?? []
              const dayHoliday = holidays.find((h) => h.date === key)
              return (
                <div key={i} className={`px-3 py-3 border-r border-slate-100 last:border-r-0 text-center ${dayHoliday?.is_closed ? 'bg-red-50' : dayHoliday ? 'bg-amber-50' : ''}`}>
                  <p className="text-xs text-slate-400 font-medium">{DAY_SHORT[i % 7]}</p>
                  <p className={`text-sm font-bold mt-0.5 ${key === toISODateString(new Date()) ? 'text-brand-600' : 'text-slate-700'}`}>
                    {format(d, 'd')}
                  </p>
                  {dayHoliday && (
                    <p className={`text-[10px] font-medium mt-0.5 ${dayHoliday.is_closed ? 'text-red-600' : 'text-amber-600'}`}>
                      {dayHoliday.is_closed ? '🔒 Closed' : `🎉 ${dayHoliday.name}`}
                    </p>
                  )}
                  {dayShifts.length > 0 && i < dayCount - 1 && (
                    <button
                      onClick={() => copyDay(key, toISODateString(days[i + 1]))}
                      className="mt-1 text-[10px] text-slate-400 hover:text-brand-600 flex items-center gap-0.5 mx-auto"
                      title={`Copy to ${DAY_SHORT[(i + 1) % 7]}`}
                    >
                      <Copy size={9} /> →{DAY_SHORT[(i + 1) % 7]}
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="grid min-h-96" style={{ gridTemplateColumns: `repeat(${dayCount}, minmax(90px, 1fr))` }}>
            {days.map((d, i) => {
              const key = toISODateString(d)
              const dayShifts = shiftsByDay[key] ?? []
              return (
                <div key={i} className="border-r border-slate-100 last:border-r-0 p-2 space-y-1.5">
                  {(() => { const counts = workerShiftCounts(dayShifts); return groupByTimeSlot(dayShifts).map((slot) => (
                    <div key={slot.key} className="rounded-lg border border-slate-200 overflow-hidden text-xs">
                      <div className="flex items-center justify-between px-2 py-1 bg-slate-50 border-b border-slate-100">
                        <span className="font-semibold text-slate-600 text-[10px]">{slot.start_time.slice(0,5)}–{slot.end_time.slice(0,5)}</span>
                        <span className="text-[9px] text-slate-400">{slot.roleGroups.length} role{slot.roleGroups.length !== 1 ? 's' : ''}</span>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {slot.roleGroups.map((rg) => (
                          <div key={rg.roleKey} style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}06` }}>
                            <div className="flex items-center gap-1.5 px-2 pt-1.5 pb-0.5">
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}20`, color: rg.worker_type_color ?? '#6366f1' }}>
                                {rg.worker_type_name ?? rg.shifts[0]?.title}{rg.required_count > 1 ? ` ×${rg.required_count}` : ''}
                              </span>
                            </div>
                            {rg.shifts.map((shift) => (
                              <div key={shift.id} className="flex items-center gap-1.5 pl-4 pr-2 py-0.5 mb-1">
                                <span className="w-px self-stretch shrink-0 rounded-full" style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}40` }} />
                                <span className="flex-1 min-w-0 truncate text-[10px] text-slate-600 pl-1">
                                  {shift.assigned_worker_name ?? <span className="text-amber-500">Unassigned</span>}
                                </span>
                                {shift.is_urgent && <span title="Sick call"><Thermometer size={9} className="text-red-500 shrink-0" /></span>}
                                {shift.assigned_to && (counts.get(shift.assigned_to) ?? 0) > 1 && (
                                  <span
                                    className="shrink-0 text-[9px] font-bold px-1 py-px rounded"
                                    style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}20`, color: rg.worker_type_color ?? '#6366f1' }}
                                    title={`${counts.get(shift.assigned_to)} shifts today`}
                                  >
                                    ×{counts.get(shift.assigned_to)}
                                  </span>
                                )}
                                <div className="flex gap-0.5 shrink-0">
                                  {shift.assigned_to && (
                                    <button onClick={() => sickCallMut.mutate(shift.id)} className="text-slate-300 hover:text-red-500" title="Sick call"><Thermometer size={10} /></button>
                                  )}
                                  {shift.assigned_to && (
                                    <button onClick={() => unassignMut.mutate(shift.id)} className="text-slate-300 hover:text-amber-500" title="Open for pickup"><UserX size={10} /></button>
                                  )}
                                  <button onClick={() => deleteMut.mutate(shift.id)} className="text-slate-300 hover:text-red-500"><Trash2 size={10} /></button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )) })()}

                  <button
                    onClick={() => onAddShift(d)}
                    className="w-full flex items-center justify-center gap-1 py-1.5 text-xs text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg border border-dashed border-slate-200 hover:border-brand-300 transition-colors"
                  >
                    <Plus size={12} />
                    Add
                  </button>
                </div>
              )
            })}
          </div>
          </>
        )}
      </div>

      {/* Calendar — mobile (stacked day-by-day) */}
      <div className="sm:hidden space-y-3">
        {days.map((d, i) => {
          const key = toISODateString(d)
          const dayShifts = shiftsByDay[key] ?? []
          const isToday = key === toISODateString(new Date())
          return (
            <div key={i} className={`card overflow-hidden ${isToday ? 'ring-2 ring-brand-300' : ''}`}>
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className={`text-sm font-bold ${isToday ? 'text-brand-600' : 'text-slate-700'}`}>
                    {format(d, 'EEE, MMM d')}
                  </span>
                  {isToday && <span className="text-[10px] font-semibold text-brand-600 bg-brand-50 px-1.5 py-0.5 rounded">TODAY</span>}
                </div>
                <div className="flex items-center gap-2">
                  {dayShifts.length > 0 && i < 6 && (
                    <button
                      onClick={() => copyDay(key, toISODateString(days[i + 1]))}
                      className="text-[11px] text-slate-400 hover:text-brand-600 flex items-center gap-0.5"
                      title={`Copy to ${DAY_SHORT[i + 1]}`}
                    >
                      <Copy size={11} /> →{DAY_SHORT[i + 1]}
                    </button>
                  )}
                  <span className="text-xs text-slate-400">{dayShifts.length} shift{dayShifts.length !== 1 ? 's' : ''}</span>
                </div>
              </div>
              <div className="p-3 space-y-2">
                {(() => { const counts = workerShiftCounts(dayShifts); return groupByTimeSlot(dayShifts).map((slot) => (
                  <div key={slot.key} className="rounded-lg border border-slate-200 overflow-hidden text-sm">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 border-b border-slate-100">
                      <span className="font-semibold text-slate-600 text-xs">{slot.start_time.slice(0,5)} – {slot.end_time.slice(0,5)}</span>
                      <span className="text-[10px] text-slate-400">{slot.roleGroups.length} role{slot.roleGroups.length !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {slot.roleGroups.map((rg) => (
                        <div key={rg.roleKey} style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}06` }}>
                          <div className="flex items-center gap-2 px-3 pt-2 pb-0.5">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}20`, color: rg.worker_type_color ?? '#6366f1' }}>
                              {rg.worker_type_name ?? rg.shifts[0]?.title}{rg.required_count > 1 ? ` ×${rg.required_count}` : ''}
                            </span>
                          </div>
                          {rg.shifts.map((shift) => (
                            <div key={shift.id} className="flex items-center gap-2 pl-5 pr-3 py-1 mb-1">
                              <span className="w-px self-stretch shrink-0 rounded-full" style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}40` }} />
                              <span className="flex-1 min-w-0 truncate text-xs text-slate-600 pl-1">
                                {shift.assigned_worker_name ?? <span className="text-amber-500">Unassigned</span>}
                              </span>
                              {shift.is_urgent && <span title="Sick call"><Thermometer size={11} className="text-red-500 shrink-0" /></span>}
                              {shift.assigned_to && (counts.get(shift.assigned_to) ?? 0) > 1 && (
                                <span
                                  className="shrink-0 text-[10px] font-bold px-1.5 py-px rounded"
                                  style={{ backgroundColor: `${rg.worker_type_color ?? '#6366f1'}20`, color: rg.worker_type_color ?? '#6366f1' }}
                                  title={`${counts.get(shift.assigned_to)} shifts today`}
                                >
                                  ×{counts.get(shift.assigned_to)}
                                </span>
                              )}
                              <div className="flex gap-1 shrink-0">
                                {shift.assigned_to && (
                                  <button onClick={() => sickCallMut.mutate(shift.id)} className="p-1 text-slate-400 hover:text-red-500 rounded" title="Sick call"><Thermometer size={13} /></button>
                                )}
                                {shift.assigned_to && (
                                  <button onClick={() => unassignMut.mutate(shift.id)} className="p-1 text-slate-400 hover:text-amber-500 rounded" title="Open for pickup"><UserX size={13} /></button>
                                )}
                                <button onClick={() => deleteMut.mutate(shift.id)} className="p-1 text-slate-400 hover:text-red-500 rounded"><Trash2 size={13} /></button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                )) })()}

                <button
                  onClick={() => onAddShift(d)}                  className="w-full flex items-center justify-center gap-1.5 py-2 text-sm text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg border border-dashed border-slate-200 hover:border-brand-300 transition-colors"
                >
                  <Plus size={14} /> Add Shift
                </button>
              </div>
            </div>
          )
        })}
      </div>
      </>
      )}

      {/* Delete confirmation modal */}
      <Modal isOpen={showDeleteConfirm} onClose={() => setShowDeleteConfirm(false)} title="Delete all shifts">
        <p className="text-sm text-slate-600 mb-5">
          This will permanently delete all <strong>{shifts.length} shift{shifts.length !== 1 ? 's' : ''}</strong> for this period. This cannot be undone.
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => deleteWeekMut.mutate()}
            disabled={deleteWeekMut.isPending}
            className="btn-primary flex-1 justify-center bg-red-600 hover:bg-red-700 focus:ring-red-500"
          >
            {deleteWeekMut.isPending ? 'Deleting…' : 'Delete all shifts'}
          </button>
          <button onClick={() => setShowDeleteConfirm(false)} className="btn-secondary">Cancel</button>
        </div>
      </Modal>

      {/* Add shift modal */}
      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title={`Add Shift — ${addDay ? format(addDay, 'EEEE, MMM d') : ''}`}>
        {/* Quick presets */}
        <div className="flex gap-2 mb-4">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => applyPreset(p)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 hover:border-brand-300 hover:bg-brand-50 text-sm font-medium text-slate-600 hover:text-brand-700 transition-colors"
            >
              <p.icon size={14} /> {p.label}
            </button>
          ))}
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div>
            <label className="label">Title</label>
            <input {...register('title', { required: true })} className="input" placeholder="e.g. Morning Shift" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Start time</label>
              <input {...register('start_time', { required: true })} type="time" className="input" />
            </div>
            <div>
              <label className="label">End time</label>
              <input {...register('end_time', { required: true })} type="time" className="input" />
            </div>
          </div>
          <div>
            <label className="label">Worker type</label>
            <select {...register('worker_type_id', { required: true })} className="input">
              <option value="">Select…</option>
              {workerTypes.map((wt: WorkerType) => (
                <option key={wt.id} value={wt.id}>{wt.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Location <span className="text-slate-400 font-normal">(optional)</span></label>
              <input {...register('location')} className="input" placeholder="e.g. Main floor" />
            </div>
            <div>
              <label className="label">Employees needed</label>
              <input
                {...register('required_count', { valueAsNumber: true, min: 1 })}
                type="number"
                min={1}
                max={50}
                defaultValue={1}
                className="input"
              />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button type="submit" disabled={createMut.isPending} className="btn-primary flex-1 justify-center">
              {createMut.isPending ? 'Adding…' : 'Add Shift'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>

      {/* Holiday action modal */}
      <Modal isOpen={!!holidayAction} onClose={() => setHolidayAction(null)} title={`Holiday: ${holidayAction?.name ?? ''}`}>
        {holidayAction && <HolidayActionPanel
          holiday={holidayAction}
          onMarkClosed={() => markClosed.mutate(holidayAction)}
          onSetCustomHours={(open, close) => setCustomHours.mutate({ holiday: holidayAction, open, close })}
          isLoading={markClosed.isPending || setCustomHours.isPending}
        />}
      </Modal>
    </div>
  )
}

function HolidayActionPanel({ holiday, onMarkClosed, onSetCustomHours, isLoading }: {
  holiday: Holiday
  onMarkClosed: () => void
  onSetCustomHours: (open: string, close: string) => void
  isLoading: boolean
}) {
  const [mode, setMode] = useState<'choose' | 'custom'>('choose')
  const [openTime, setOpenTime] = useState(holiday.custom_open_time ?? '10:00')
  const [closeTime, setCloseTime] = useState(holiday.custom_close_time ?? '16:00')

  if (mode === 'custom') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Set custom operating hours for <strong>{holiday.name}</strong> ({format(new Date(holiday.date + 'T00:00:00'), 'EEEE, MMM d')}).
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Open time</label>
            <input type="time" className="input" value={openTime} onChange={(e) => setOpenTime(e.target.value)} />
          </div>
          <div>
            <label className="label">Close time</label>
            <input type="time" className="input" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-slate-400">
          Shifts outside these hours can be removed or adjusted manually.
        </p>
        <div className="flex gap-2 pt-1">
          <button
            className="btn-primary flex-1 justify-center"
            onClick={() => onSetCustomHours(openTime, closeTime)}
            disabled={isLoading}
          >
            {isLoading ? 'Saving…' : 'Save Custom Hours'}
          </button>
          <button className="btn-secondary" onClick={() => setMode('choose')}>Back</button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        <strong>{holiday.name}</strong> is on{' '}
        <strong>{format(new Date(holiday.date + 'T00:00:00'), 'EEEE, MMM d, yyyy')}</strong>.
        How would you like to handle scheduling?
      </p>
      <div className="grid gap-3">
        <button
          onClick={onMarkClosed}
          disabled={isLoading}
          className="flex items-center gap-3 p-4 rounded-lg border-2 border-red-200 hover:border-red-400 hover:bg-red-50 transition-colors text-left"
        >
          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-red-100 text-red-600 shrink-0">
            <CalendarOff size={20} />
          </div>
          <div>
            <p className="font-semibold text-slate-800">Mark as Closed</p>
            <p className="text-xs text-slate-500">No shifts needed. All existing shifts for this day will be removed.</p>
          </div>
        </button>
        <button
          onClick={() => setMode('custom')}
          className="flex items-center gap-3 p-4 rounded-lg border-2 border-blue-200 hover:border-blue-400 hover:bg-blue-50 transition-colors text-left"
        >
          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-blue-100 text-blue-600 shrink-0">
            <Clock size={20} />
          </div>
          <div>
            <p className="font-semibold text-slate-800">Set Custom Hours</p>
            <p className="text-xs text-slate-500">Open with reduced hours — set a custom open/close time for the day.</p>
          </div>
        </button>
        <button
          onClick={() => setMode('choose')}
          className="flex items-center gap-3 p-4 rounded-lg border-2 border-slate-200 hover:border-slate-400 hover:bg-slate-50 transition-colors text-left"
        >
          <div className="flex items-center justify-center w-10 h-10 rounded-full bg-slate-100 text-slate-600 shrink-0">
            <Sun size={20} />
          </div>
          <div>
            <p className="font-semibold text-slate-800">Normal Schedule</p>
            <p className="text-xs text-slate-500">Keep the regular schedule — no changes for this holiday.</p>
          </div>
        </button>
      </div>
    </div>
  )
}
