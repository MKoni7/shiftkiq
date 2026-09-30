import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Save, RotateCcw } from 'lucide-react'
import { availabilityApi } from '../../api/availability'
import { DAY_NAMES, getMondayOfWeek, toISODateString } from '../../lib/utils'
import { PageLoader } from '../../components/common/LoadingSpinner'
import toast from 'react-hot-toast'

const HOURS = Array.from({ length: 24 }, (_, i) => {
  const h = i.toString().padStart(2, '0')
  return `${h}:00`
})

type DaySlot = { is_available: boolean; start_time: string; end_time: string }
type WeekSlots = Record<number, DaySlot>

const defaultDay = (): DaySlot => ({ is_available: false, start_time: '09:00', end_time: '17:00' })

const toSubmitPayload = (slots: WeekSlots, weekStartStr: string) => ({
  week_start: weekStartStr,
  slots: Object.entries(slots)
    .filter(([, s]) => s.is_available)
    .map(([day, s]) => ({ day_of_week: Number(day), start_time: s.start_time + ':00', end_time: s.end_time + ':00' })),
})

const toTemplatePayload = (slots: WeekSlots) =>
  Object.entries(slots)
    .filter(([, s]) => s.is_available)
    .map(([day, s]) => ({ day_of_week: Number(day), start_time: s.start_time + ':00', end_time: s.end_time + ':00', is_available: true }))

export default function AvailabilityPage() {
  const qc = useQueryClient()
  const weekStart = toISODateString(getMondayOfWeek(new Date()))
  const [slots, setSlots] = useState<WeekSlots>(() =>
    Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, defaultDay()]))
  )
  const [loaded, setLoaded] = useState(false)

  const { isLoading } = useQuery({
    queryKey: ['my-availability'],
    queryFn: availabilityApi.getMy,
    onSuccess: (data: any[]) => {
      if (!loaded) {
        const base: WeekSlots = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, defaultDay()]))
        data.forEach((a) => {
          base[a.day_of_week] = {
            is_available: true,
            start_time: a.start_time.substring(0, 5),
            end_time: a.end_time.substring(0, 5),
          }
        })
        setSlots(base)
        setLoaded(true)
      }
    },
  } as any)

  const { data: template } = useQuery({
    queryKey: ['availability-template'],
    queryFn: availabilityApi.getTemplate,
  })

  const submitMutation = useMutation({
    mutationFn: () => availabilityApi.submit(toSubmitPayload(slots, weekStart)),
    onSuccess: () => { toast.success('Availability saved'); qc.invalidateQueries({ queryKey: ['my-availability'] }) },
    onError: () => toast.error('Failed to save availability'),
  })

  const saveTemplateMutation = useMutation({
    mutationFn: () => availabilityApi.saveTemplate(toTemplatePayload(slots)),
    onSuccess: () => { toast.success('Template saved'); qc.invalidateQueries({ queryKey: ['availability-template'] }) },
    onError: () => toast.error('Failed to save template'),
  })

  const loadTemplate = () => {
    if (!template || template.length === 0) { toast.error('No template saved yet'); return }
    const base: WeekSlots = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [i, defaultDay()]))
    template.forEach((a: any) => {
      base[a.day_of_week] = { is_available: true, start_time: a.start_time.substring(0, 5), end_time: a.end_time.substring(0, 5) }
    })
    setSlots(base)
    toast.success('Template loaded')
  }

  const toggle = (day: number) =>
    setSlots((prev) => ({ ...prev, [day]: { ...prev[day], is_available: !prev[day].is_available } }))

  const setField = (day: number, field: 'start_time' | 'end_time', value: string) =>
    setSlots((prev) => ({ ...prev, [day]: { ...prev[day], [field]: value } }))

  if (isLoading) return <PageLoader />

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <p className="text-sm text-slate-500">Set your weekly availability. The scheduler will use this to assign shifts.</p>
        <div className="flex gap-2 flex-wrap">
          <button className="btn-secondary flex items-center gap-1.5 text-sm" onClick={loadTemplate}>
            <RotateCcw size={14} /> Load Template
          </button>
          <button className="btn-secondary text-sm" onClick={() => saveTemplateMutation.mutate()} disabled={saveTemplateMutation.isPending}>
            Save as Template
          </button>
          <button className="btn-primary flex items-center gap-1.5 text-sm" onClick={() => submitMutation.mutate()} disabled={submitMutation.isPending}>
            <Save size={14} /> {submitMutation.isPending ? 'Saving...' : 'Save Availability'}
          </button>
        </div>
      </div>

      <div className="card divide-y divide-slate-100">
        {DAY_NAMES.map((day, i) => (
          <div key={i} className="flex items-center gap-4 px-5 py-4 flex-wrap">
            <div className="w-28">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="w-4 h-4 accent-brand-600"
                  checked={slots[i].is_available}
                  onChange={() => toggle(i)}
                />
                <span className={`font-medium text-sm ${slots[i].is_available ? 'text-slate-800' : 'text-slate-400'}`}>{day}</span>
              </label>
            </div>

            {slots[i].is_available ? (
              <div className="flex items-center gap-3">
                <select
                  className="input w-28 text-sm"
                  value={slots[i].start_time}
                  onChange={(e) => setField(i, 'start_time', e.target.value)}
                >
                  {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <span className="text-slate-400 text-sm">to</span>
                <select
                  className="input w-28 text-sm"
                  value={slots[i].end_time}
                  onChange={(e) => setField(i, 'end_time', e.target.value)}
                >
                  {HOURS.filter((h) => h > slots[i].start_time).map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
                <span className="text-xs text-slate-400">
                  {(() => {
                    const [sh] = slots[i].start_time.split(':').map(Number)
                    const [eh] = slots[i].end_time.split(':').map(Number)
                    return `${eh - sh}h`
                  })()}
                </span>
              </div>
            ) : (
              <span className="text-sm text-slate-400 italic">Unavailable</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
