import { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Timer,
  ChevronLeft,
  ChevronRight,
  CheckCircle,
  Flag,
  Users,
  Clock,
  AlertTriangle,
  MapPin,
} from 'lucide-react'
import { format, addDays, subDays, startOfWeek } from 'date-fns'
import { timeClockApi } from '../../api/timeClock'
import { usersApi } from '../../api/users'
import { toISODateString, getApiError } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import type { TimeClockEntry, TimeClockSummary } from '../../types'
import { showErrorToast, showToast } from '../../lib/toast'

export default function Timesheet() {
  const qc = useQueryClient()
  const [weekStart, setWeekStart] = useState(
    startOfWeek(new Date(), { weekStartsOn: 1 })
  )
  const weekEnd = addDays(weekStart, 6)
  const [filterUser, setFilterUser] = useState('')
  const [tab, setTab] = useState<'entries' | 'summary' | 'live' | 'geofence'>('live')

  // Geofence form state
  const [geoLat, setGeoLat] = useState('')
  const [geoLng, setGeoLng] = useState('')
  const [geoRadius, setGeoRadius] = useState('100')
  const [geoUseMyLoc, setGeoUseMyLoc] = useState(false)

  const { data: workers = [] } = useQuery({
    queryKey: ['workers'],
    queryFn: usersApi.list,
    select: (list) => list.filter((u) => u.role === 'worker'),
  })

  const { data: entries = [], isLoading: loadingEntries } = useQuery({
    queryKey: ['tc-team', toISODateString(weekStart), toISODateString(weekEnd), filterUser],
    queryFn: () =>
      timeClockApi.teamEntries({
        start: toISODateString(weekStart),
        end: toISODateString(weekEnd),
        user_id: filterUser || undefined,
      }),
  })

  const { data: summary = [], isLoading: loadingSummary } = useQuery({
    queryKey: ['tc-summary', toISODateString(weekStart)],
    queryFn: () => timeClockApi.teamSummary(toISODateString(weekStart)),
    enabled: tab === 'summary',
  })

  const { data: activeNow = [] } = useQuery({
    queryKey: ['tc-active'],
    queryFn: timeClockApi.teamActive,
    refetchInterval: 30_000,
    enabled: tab === 'live',
  })

  const approveMut = useMutation({
    mutationFn: (id: string) => timeClockApi.approve(id),
    onSuccess: () => {
      showToast('Approved')
      qc.invalidateQueries({ queryKey: ['tc-team'] })
    },
    onError: (e) => showErrorToast(getApiError(e)),
  })

  const flagMut = useMutation({
    mutationFn: (id: string) => timeClockApi.flag(id),
    onSuccess: () => {
      showToast('Flagged')
      qc.invalidateQueries({ queryKey: ['tc-team'] })
    },
    onError: (e) => showErrorToast(getApiError(e)),
  })

  const { data: geofence, isLoading: loadingGeofence } = useQuery({
    queryKey: ['tc-geofence'],
    queryFn: timeClockApi.getGeofence,
  })

  const setGeofenceMut = useMutation({
    mutationFn: (params: { enabled: boolean; latitude?: number; longitude?: number; radius_meters?: number }) =>
      timeClockApi.setGeofence(params),
    onSuccess: () => {
      showToast('Geofence saved')
      qc.invalidateQueries({ queryKey: ['tc-geofence'] })
    },
    onError: (e) => showErrorToast(getApiError(e, 'Failed to save geofence')),
  })

  const handleEnableGeofence = () => {
    const lat = parseFloat(geoLat)
    const lng = parseFloat(geoLng)
    const radius = parseFloat(geoRadius)
    if (isNaN(lat) || isNaN(lng) || isNaN(radius)) {
      showErrorToast('Please enter valid coordinates and radius')
      return
    }
    setGeofenceMut.mutate({ enabled: true, latitude: lat, longitude: lng, radius_meters: radius })
  }

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) { showErrorToast('Geolocation not supported'); return }
    setGeoUseMyLoc(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLat(pos.coords.latitude.toFixed(6))
        setGeoLng(pos.coords.longitude.toFixed(6))
        setGeoUseMyLoc(false)
      },
      () => { showErrorToast('Location access denied'); setGeoUseMyLoc(false) },
      { timeout: 10_000 }
    )
  }

  const prevWeek = () => setWeekStart((d) => subDays(d, 7))
  const nextWeek = () => setWeekStart((d) => addDays(d, 7))

  const totalHours = useMemo(
    () => entries.filter((e) => e.total_hours).reduce((s, e) => s + (e.total_hours ?? 0), 0),
    [entries]
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Time Clock</h1>
          <p className="text-slate-500 text-sm mt-1">Track and manage team hours</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 rounded-lg p-1 w-fit">
        {(['live', 'entries', 'summary', 'geofence'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              tab === t ? 'bg-white shadow text-slate-800' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {t === 'live' ? 'Live' : t === 'entries' ? 'Entries' : t === 'summary' ? 'Summary' : 'Geofence'}
          </button>
        ))}
      </div>

      {/* LIVE TAB */}
      {tab === 'live' && (
        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center gap-2 mb-4">
              <span className="w-2.5 h-2.5 rounded-full bg-green-500 animate-pulse" />
              <h2 className="section-title">Currently Clocked In ({activeNow.length})</h2>
            </div>
            {activeNow.length === 0 ? (
              <p className="text-sm text-slate-400">No one is currently clocked in</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeNow.map((e) => (
                  <div key={e.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{e.user_name}</p>
                      <p className="text-xs text-slate-500">
                        Since {format(new Date(e.clock_in), 'h:mm a')}
                        {e.shift_title && <span> — {e.shift_title}</span>}
                      </p>
                    </div>
                    <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                      Active
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ENTRIES TAB */}
      {tab === 'entries' && (
        <div className="space-y-4">
          {/* Week nav + filter */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <button onClick={prevWeek} className="btn btn-ghost p-1.5"><ChevronLeft size={18} /></button>
              <span className="text-sm font-medium text-slate-700 w-44 text-center">
                {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
              </span>
              <button onClick={nextWeek} className="btn btn-ghost p-1.5"><ChevronRight size={18} /></button>
            </div>
            <select
              value={filterUser}
              onChange={(e) => setFilterUser(e.target.value)}
              className="input text-sm py-1.5 w-48"
            >
              <option value="">All workers</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>{w.full_name}</option>
              ))}
            </select>
            <div className="ml-auto text-sm text-slate-500">
              {totalHours.toFixed(1)}h total • {entries.length} entries
            </div>
          </div>

          {/* Entries list */}
          <div className="card overflow-hidden">
            {loadingEntries ? (
              <div className="p-8 text-center text-slate-400 text-sm">Loading…</div>
            ) : entries.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">No entries for this period</div>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Worker</th>
                    <th className="px-4 py-2.5 text-left font-medium">Date</th>
                    <th className="px-4 py-2.5 text-left font-medium">Clock In</th>
                    <th className="px-4 py-2.5 text-left font-medium">Clock Out</th>
                    <th className="px-4 py-2.5 text-left font-medium">Hours</th>
                    <th className="px-4 py-2.5 text-left font-medium">Status</th>
                    <th className="px-4 py-2.5 text-left font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">{entry.user_name}</td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {format(new Date(entry.clock_in), 'EEE, MMM d')}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {format(new Date(entry.clock_in), 'h:mm a')}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        {entry.clock_out ? format(new Date(entry.clock_out), 'h:mm a') : '—'}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {entry.total_hours != null ? `${entry.total_hours}h` : '—'}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                          entry.status === 'clocked_in' ? 'bg-green-100 text-green-700' :
                          entry.status === 'approved' ? 'bg-brand-100 text-brand-700' :
                          entry.status === 'flagged' ? 'bg-red-100 text-red-700' :
                          'bg-amber-100 text-amber-700'
                        }`}>
                          {entry.status === 'clocked_in' ? 'Active' :
                           entry.status === 'clocked_out' ? 'Pending' :
                           entry.status.charAt(0).toUpperCase() + entry.status.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        {(entry.status === 'clocked_out') && (
                          <div className="flex gap-1">
                            <button
                              onClick={() => approveMut.mutate(entry.id)}
                              title="Approve"
                              className="p-1 rounded hover:bg-green-100 text-green-600"
                            >
                              <CheckCircle size={16} />
                            </button>
                            <button
                              onClick={() => flagMut.mutate(entry.id)}
                              title="Flag"
                              className="p-1 rounded hover:bg-red-100 text-red-600"
                            >
                              <Flag size={16} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* SUMMARY TAB */}
      {tab === 'summary' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <button onClick={prevWeek} className="btn btn-ghost p-1.5"><ChevronLeft size={18} /></button>
              <span className="text-sm font-medium text-slate-700 w-44 text-center">
                {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
              </span>
              <button onClick={nextWeek} className="btn btn-ghost p-1.5"><ChevronRight size={18} /></button>
            </div>
          </div>

          <div className="card overflow-hidden">
            {loadingSummary ? (
              <div className="p-8 text-center text-slate-400 text-sm">Loading…</div>
            ) : summary.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-sm">No data for this week</div>
            ) : (
              <table className="min-w-full text-sm">
                <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-medium">Worker</th>
                    <th className="px-4 py-2.5 text-right font-medium">Scheduled</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actual</th>
                    <th className="px-4 py-2.5 text-right font-medium">Variance</th>
                    <th className="px-4 py-2.5 text-right font-medium">Entries</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.map((row) => (
                    <tr key={row.user_id} className="hover:bg-slate-50/50">
                      <td className="px-4 py-2.5 font-medium text-slate-800">{row.user_name}</td>
                      <td className="px-4 py-2.5 text-right text-slate-600">{row.scheduled_hours}h</td>
                      <td className="px-4 py-2.5 text-right font-medium text-slate-800">{row.actual_hours}h</td>
                      <td className={`px-4 py-2.5 text-right font-medium ${
                        row.variance > 0 ? 'text-green-600' :
                        row.variance < 0 ? 'text-red-600' : 'text-slate-500'
                      }`}>
                        {row.variance > 0 ? '+' : ''}{row.variance}h
                      </td>
                      <td className="px-4 py-2.5 text-right text-slate-600">{row.entries}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
      {/* GEOFENCE TAB */}
      {tab === 'geofence' && (
        <div className="space-y-4 max-w-lg">
          {/* Current status */}
          <div className={`flex items-center gap-3 p-4 rounded-xl border ${
            geofence?.enabled
              ? 'bg-green-50 border-green-200 text-green-800'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <MapPin size={20} className="shrink-0" />
            <div>
              <p className="font-medium text-sm">
                {geofence?.enabled ? 'Geofence active' : 'Geofence disabled'}
              </p>
              {geofence?.enabled && (
                <p className="text-xs mt-0.5">
                  {geofence.latitude?.toFixed(5)}, {geofence.longitude?.toFixed(5)} · radius {geofence.radius_meters}m
                </p>
              )}
            </div>
            {geofence?.enabled && (
              <button
                onClick={() => setGeofenceMut.mutate({ enabled: false })}
                disabled={setGeofenceMut.isPending}
                className="ml-auto text-xs font-medium text-red-600 hover:underline"
              >
                Disable
              </button>
            )}
          </div>

          {/* Configure */}
          <div className="card p-5 space-y-4">
            <h2 className="font-semibold text-slate-800">Set Store Location</h2>
            <p className="text-sm text-slate-500">
              Employees can only clock in when they are within the allowed radius of this location.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Latitude</label>
                <input
                  type="number"
                  step="any"
                  value={geoLat}
                  onChange={(e) => setGeoLat(e.target.value)}
                  placeholder="e.g. 40.712776"
                  className="input"
                />
              </div>
              <div>
                <label className="label">Longitude</label>
                <input
                  type="number"
                  step="any"
                  value={geoLng}
                  onChange={(e) => setGeoLng(e.target.value)}
                  placeholder="e.g. -74.005974"
                  className="input"
                />
              </div>
            </div>

            <div>
              <label className="label">Allowed radius (metres)</label>
              <input
                type="number"
                min="10"
                max="50000"
                value={geoRadius}
                onChange={(e) => setGeoRadius(e.target.value)}
                className="input"
              />
              <p className="text-xs text-slate-400 mt-1">Recommended: 50–200 m for a single store.</p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleUseMyLocation}
                disabled={geoUseMyLoc}
                className="btn btn-secondary text-sm"
              >
                {geoUseMyLoc ? 'Getting location…' : 'Use my current location'}
              </button>
              <button
                onClick={handleEnableGeofence}
                disabled={setGeofenceMut.isPending}
                className="btn btn-primary text-sm"
              >
                {setGeofenceMut.isPending ? 'Saving…' : 'Save & Enable'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
