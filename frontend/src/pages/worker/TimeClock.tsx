import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Timer, Play, Square, Clock, CheckCircle, MapPin, AlertTriangle } from 'lucide-react'
import { format, formatDistanceToNowStrict } from 'date-fns'
import { timeClockApi } from '../../api/timeClock'
import { shiftsApi } from '../../api/shifts'
import { useAuthStore } from '../../store/authStore'
import { getMondayOfWeek, toISODateString, getApiError, formatTime } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { showErrorToast, showToast } from '../../lib/toast'

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10_000, maximumAge: 30_000 })
  )
}

export default function TimeClock() {
  const { user } = useAuthStore()
  const qc = useQueryClient()
  const [elapsed, setElapsed] = useState('')
  const [selectedShift, setSelectedShift] = useState('')
  const [locError, setLocError] = useState('')

  const { data: active, isLoading: loadingActive } = useQuery({
    queryKey: ['time-clock-active'],
    queryFn: timeClockApi.active,
    refetchInterval: 30_000,
  })

  const { data: geofence } = useQuery({
    queryKey: ['time-clock-geofence'],
    queryFn: timeClockApi.getGeofence,
  })

  const weekStart = getMondayOfWeek(new Date())
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)

  const { data: todayShifts = [] } = useQuery({
    queryKey: ['shifts-today-clock'],
    queryFn: () => shiftsApi.list({
      week_start: toISODateString(new Date()),
      week_end: toISODateString(new Date()),
    }),
    select: (s) => s.filter((sh) => sh.assigned_to === user?.id && sh.status === 'assigned'),
  })

  const { data: history = [], isLoading: loadingHistory } = useQuery({
    queryKey: ['time-clock-history'],
    queryFn: () => timeClockApi.myEntries({
      start: toISODateString(weekStart),
      end: toISODateString(weekEnd),
    }),
  })

  // Live timer
  useEffect(() => {
    if (!active?.clock_in) { setElapsed(''); return }
    const tick = () => {
      setElapsed(formatDistanceToNowStrict(new Date(active.clock_in), { unit: undefined }))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [active?.clock_in])

  const clockInMut = useMutation({
    mutationFn: async () => {
      setLocError('')
      let lat: number | undefined
      let lng: number | undefined
      if (geofence?.enabled) {
        if (!navigator.geolocation) {
          throw new Error('Geolocation is not supported by your browser.')
        }
        try {
          const pos = await getPosition()
          lat = pos.coords.latitude
          lng = pos.coords.longitude
        } catch {
          throw new Error('Location access denied. Please enable location to clock in.')
        }
      }
      return timeClockApi.clockIn(selectedShift || undefined, undefined, lat, lng)
    },
    onSuccess: () => {
      showToast('Clocked in!')
      qc.invalidateQueries({ queryKey: ['time-clock-active'] })
      qc.invalidateQueries({ queryKey: ['time-clock-history'] })
    },
    onError: (e: unknown) => {
      const msg = e instanceof Error ? e.message : getApiError(e, 'Clock-in failed')
      setLocError(msg)
      showErrorToast(msg)
    },
  })

  const clockOutMut = useMutation({
    mutationFn: () => timeClockApi.clockOut(),
    onSuccess: () => {
      showToast('Clocked out!')
      qc.invalidateQueries({ queryKey: ['time-clock-active'] })
      qc.invalidateQueries({ queryKey: ['time-clock-history'] })
    },
    onError: (e) => showErrorToast(getApiError(e, 'Clock-out failed')),
  })

  if (loadingActive) return <PageLoader />

  const weekHours = history
    .filter((e) => e.total_hours)
    .reduce((s, e) => s + (e.total_hours ?? 0), 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Time Clock</h1>
        <p className="text-slate-500 text-sm mt-1">Clock in and out of your shifts</p>
      </div>

      {/* Geofence notice */}
      {geofence?.enabled && (
        <div className="flex items-center gap-2 px-4 py-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-700 text-sm">
          <MapPin size={16} className="shrink-0" />
          Location verification is required — you must be at the store to clock in.
        </div>
      )}

      {/* Clock card */}
      <div className="card p-8 text-center space-y-6">
        {active ? (
          <>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-green-100 text-green-700 rounded-full text-sm font-medium">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              Clocked In
            </div>
            <div>
              <p className="text-5xl font-bold text-slate-800 tabular-nums">{elapsed}</p>
              <p className="text-sm text-slate-500 mt-2">
                Since {format(new Date(active.clock_in), 'h:mm a')}
                {active.shift_title && <span> — {active.shift_title}</span>}
              </p>
            </div>
            <button
              onClick={() => clockOutMut.mutate()}
              disabled={clockOutMut.isPending}
              className="inline-flex items-center gap-2 px-8 py-4 bg-red-600 text-white rounded-2xl text-lg font-semibold hover:bg-red-700 transition-colors disabled:opacity-50"
            >
              <Square size={22} />
              {clockOutMut.isPending ? 'Clocking out…' : 'Clock Out'}
            </button>
          </>
        ) : (
          <>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-slate-100 text-slate-500 rounded-full text-sm font-medium">
              <Clock size={14} /> Not Clocked In
            </div>
            {todayShifts.length > 0 && (
              <div>
                <label className="label text-center">Select shift (optional)</label>
                <select
                  value={selectedShift}
                  onChange={(e) => setSelectedShift(e.target.value)}
                  className="input max-w-xs mx-auto"
                >
                  <option value="">No specific shift</option>
                  {todayShifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} — {formatTime(s.start_time)}–{formatTime(s.end_time)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {locError && (
              <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 border border-red-200 rounded-xl px-4 py-3">
                <AlertTriangle size={16} className="shrink-0" />
                {locError}
              </div>
            )}
            <button
              onClick={() => clockInMut.mutate()}
              disabled={clockInMut.isPending}
              className="inline-flex items-center gap-2 px-8 py-4 bg-green-600 text-white rounded-2xl text-lg font-semibold hover:bg-green-700 transition-colors disabled:opacity-50"
            >
              {geofence?.enabled ? <MapPin size={22} /> : <Play size={22} />}
              {clockInMut.isPending ? 'Verifying location…' : 'Clock In'}
            </button>
          </>
        )}
      </div>

      {/* Week stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-slate-800">{weekHours.toFixed(1)}h</p>
          <p className="text-xs text-slate-500 mt-1">This Week</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-slate-800">{history.length}</p>
          <p className="text-xs text-slate-500 mt-1">Entries</p>
        </div>
        <div className="card p-4 text-center">
          <p className="text-2xl font-bold text-slate-800">
            {history.filter((e) => e.status === 'approved').length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Approved</p>
        </div>
      </div>

      {/* History */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="section-title">This Week's Entries</h2>
        </div>
        {loadingHistory ? (
          <div className="p-8 text-center text-slate-400 text-sm">Loading…</div>
        ) : history.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">No entries this week</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((entry) => (
              <div key={entry.id} className="flex items-center gap-3 px-5 py-3">
                <div className={`w-2 h-8 rounded-full shrink-0 ${
                  entry.status === 'clocked_in' ? 'bg-green-400' :
                  entry.status === 'approved' ? 'bg-brand-400' :
                  entry.status === 'flagged' ? 'bg-red-400' : 'bg-slate-300'
                }`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800">
                    {format(new Date(entry.clock_in), 'EEE, MMM d')} — {format(new Date(entry.clock_in), 'h:mm a')}
                    {entry.clock_out && ` to ${format(new Date(entry.clock_out), 'h:mm a')}`}
                  </p>
                  <p className="text-xs text-slate-500">
                    {entry.shift_title && <span>{entry.shift_title} • </span>}
                    {entry.total_hours != null ? `${entry.total_hours}h` : 'In progress'}
                  </p>
                </div>
                <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                  entry.status === 'clocked_in' ? 'bg-green-100 text-green-700' :
                  entry.status === 'approved' ? 'bg-brand-100 text-brand-700' :
                  entry.status === 'flagged' ? 'bg-red-100 text-red-700' :
                  'bg-slate-100 text-slate-600'
                }`}>
                  {entry.status === 'clocked_in' ? 'Active' :
                   entry.status === 'clocked_out' ? 'Pending' :
                   entry.status.charAt(0).toUpperCase() + entry.status.slice(1)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

