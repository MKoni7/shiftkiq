import api from '../lib/axios'

export interface Holiday {
  id: string
  organization_id: string
  name: string
  date: string
  is_closed: boolean
  custom_open_time: string | null
  custom_close_time: string | null
  notes: string | null
  recurring: boolean
  created_at: string
  updated_at: string
}

export interface CountryInfo {
  code: string
  name: string
  count: number
}

export interface CountryHolidayPreview {
  name: string
  date: string
  recurring: boolean
}

export const holidaysApi = {
  list: (year?: number) =>
    api.get<Holiday[]>('/holidays/', { params: year ? { year } : undefined }).then((r) => r.data),

  check: (start: string, end: string) =>
    api.get<Holiday[]>('/holidays/check', { params: { start, end } }).then((r) => r.data),

  create: (payload: Partial<Holiday>) =>
    api.post<Holiday>('/holidays/', payload).then((r) => r.data),

  update: (id: string, payload: Partial<Holiday>) =>
    api.put<Holiday>(`/holidays/${id}`, payload).then((r) => r.data),

  remove: (id: string) => api.delete(`/holidays/${id}`),

  // Country import
  countries: () =>
    api.get<CountryInfo[]>('/holidays/countries').then((r) => r.data),

  previewCountry: (code: string, year: number) =>
    api.get<CountryHolidayPreview[]>(`/holidays/countries/${code}`, { params: { year } }).then((r) => r.data),

  importCountry: (code: string, year: number) =>
    api.post<Holiday[]>(`/holidays/countries/${code}/import`, null, { params: { year } }).then((r) => r.data),
}
