import api from '../lib/axios'
import type { TimeClockEntry, TimeClockSummary } from '../types'

export interface GeofenceSettings {
  enabled: boolean
  latitude: number | null
  longitude: number | null
  radius_meters: number | null
}

export const timeClockApi = {
  // Worker
  myEntries: (params?: { start?: string; end?: string }) =>
    api.get<TimeClockEntry[]>('/time-clock/me', { params }).then((r) => r.data),

  active: () =>
    api.get<TimeClockEntry | null>('/time-clock/me/active').then((r) => r.data),

  clockIn: (shift_id?: string, notes?: string, latitude?: number, longitude?: number) =>
    api.post<TimeClockEntry>('/time-clock/clock-in', null, { params: { shift_id, notes, latitude, longitude } }).then((r) => r.data),

  clockOut: (notes?: string) =>
    api.post<TimeClockEntry>('/time-clock/clock-out', null, { params: { notes } }).then((r) => r.data),

  getGeofence: () =>
    api.get<GeofenceSettings>('/time-clock/geofence').then((r) => r.data),

  // Manager
  teamEntries: (params?: { start?: string; end?: string; user_id?: string; status?: string }) =>
    api.get<TimeClockEntry[]>('/time-clock/team', { params }).then((r) => r.data),

  teamActive: () =>
    api.get<TimeClockEntry[]>('/time-clock/team/active').then((r) => r.data),

  teamSummary: (week_start: string) =>
    api.get<TimeClockSummary[]>('/time-clock/team/summary', { params: { week_start } }).then((r) => r.data),

  approve: (id: string) =>
    api.put<TimeClockEntry>(`/time-clock/${id}/approve`).then((r) => r.data),

  flag: (id: string, manager_notes?: string) =>
    api.put<TimeClockEntry>(`/time-clock/${id}/flag`, null, { params: { manager_notes } }).then((r) => r.data),

  edit: (id: string, params: { clock_in?: string; clock_out?: string; manager_notes?: string }) =>
    api.put<TimeClockEntry>(`/time-clock/${id}`, null, { params }).then((r) => r.data),

  setGeofence: (params: { enabled: boolean; latitude?: number; longitude?: number; radius_meters?: number }) =>
    api.put<GeofenceSettings>('/time-clock/geofence', null, { params }).then((r) => r.data),
}
