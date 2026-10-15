import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2, FileText, X, Pencil, Shield, AlertTriangle } from 'lucide-react'
import { shiftsApi } from '../../api/shifts'
import { workerTypesApi } from '../../api/workerTypes'
import { rolesApi } from '../../api/roles'
import { PageLoader } from '../../components/common/LoadingSpinner'
import { useForm } from 'react-hook-form'
import { DAY_NAMES, getApiError, TIME_OPTIONS, formatTimeOption } from '../../lib/utils'
import { coverageGaps, newProblems, savedProblems, suggestedStart, OVERLAP_PREFIX } from '../../lib/templateRules'
import DayTimeline from '../../components/schedule/DayTimeline'
import { rulesApi } from '../../api/schedule'
import StoreHoursCard from '../../components/schedule/StoreHoursCard'
import { Callout, Modal } from '../../ui'
import type { WorkerType, ShiftTemplate, CustomRole } from '../../types'
import { showErrorToast, showToast } from '../../lib/toast'

interface TmplForm {
  name: string
  start_time: string
  end_time: string
  location: string
}

interface EditForm {
  name: string
  day_of_week: number
  start_time: string
  end_time: string
  location: string
}

interface Slot {
  worker_type_id: string
  count: number
}

interface RoleReq {
  custom_role_id: string
  required_count: number
  name?: string
  color?: string
}

export default function ShiftTemplates() {
  const qc = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState<ShiftTemplate | null>(null)
  const [selectedDays, setSelectedDays] = useState<number[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [editSlots, setEditSlots] = useState<Slot[]>([])
  const [flexibleRoles, setFlexibleRoles] = useState(false)
  const [editFlexibleRoles, setEditFlexibleRoles] = useState(false)
  const [roleReqs, setRoleReqs] = useState<RoleReq[]>([])
  const [editRoleReqs, setEditRoleReqs] = useState<RoleReq[]>([])
  const [submitting, setSubmitting] = useState(false)
  // Shown inside the create/edit dialogs (and above the list for "Copy to…") instead of a corner toast.
  const [createError, setCreateError] = useState<string | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [copyError, setCopyError] = useState<string | null>(null)
  const { register, handleSubmit, reset, watch, setValue } = useForm<TmplForm>()
  const { register: registerEdit, handleSubmit: handleEditSubmit, reset: resetEdit, watch: watchEdit } = useForm<EditForm>()
  // Once the owner picks a start time themselves, stop prefilling it from the day's last template.
  const [startTouched, setStartTouched] = useState(false)

  const { data: templates = [], isLoading } = useQuery({ queryKey: ['templates'], queryFn: shiftsApi.listTemplates })
  const { data: workerTypes = [] } = useQuery({ queryKey: ['worker-types'], queryFn: workerTypesApi.list })
  const { data: customRoles = [] } = useQuery({ queryKey: ['roles'], queryFn: rolesApi.list })
  const { data: settings } = useQuery({ queryKey: ['scheduling-settings'], queryFn: rulesApi.getSettings })

  const deleteMut = useMutation({
    mutationFn: shiftsApi.deleteTemplate,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['templates'] }); showToast('Template deleted') },
  })

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      shiftsApi.updateTemplate(id, payload as Partial<ShiftTemplate>),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['templates'] })
      showToast('Template updated')
      setEditingTemplate(null)
    },
    onError: (e) => setEditError(getApiError(e, "Couldn't save this template")),
  })

  // -- Slot helpers for create --
  const addSlot = () => {
    if (workerTypes.length === 0) return
    setSlots((prev) => [...prev, { worker_type_id: workerTypes[0].id, count: 1 }])
  }
  const updateSlot = (idx: number, field: keyof Slot, value: string | number) => {
    setSlots((prev) => prev.map((s, i) => i === idx ? { ...s, [field]: value } : s))
  }
  const removeSlot = (idx: number) => {
    setSlots((prev) => prev.filter((_, i) => i !== idx))
  }

  // -- Slot helpers for edit --
  const addEditSlot = () => {
    if (workerTypes.length === 0) return
    setEditSlots((prev) => [...prev, { worker_type_id: workerTypes[0].id, count: 1 }])
  }
  const updateEditSlot = (idx: number, field: keyof Slot, value: string | number) => {
    setEditSlots((prev) => prev.map((s, i) => i === idx ? { ...s, [field]: value } : s))
  }
  const removeEditSlot = (idx: number) => {
    setEditSlots((prev) => prev.filter((_, i) => i !== idx))
  }

  // -- Create: one template per selected day, with all slots embedded --
  const onSubmit = async (d: TmplForm) => {
    if (selectedDays.length === 0) { showErrorToast('Pick at least one day'); return }
    if (slots.length === 0) { showErrorToast('Add at least one worker type'); return }
    // Checked live for every selected day, so a clash never leaves the week half-created.
    if (createProblems.length) return
    setCreateError(null)
    setSubmitting(true)
    try {
      for (const day of selectedDays) {
        await shiftsApi.createTemplate({
          name: d.name,
          day_of_week: day,
          start_time: d.start_time,
          end_time: d.end_time,
          location: d.location || undefined,
          slots: slots.map((s) => ({ worker_type_id: s.worker_type_id, required_count: s.count })),
          role_requirements: roleReqs.filter((r) => r.required_count > 0),
          flexible_roles: flexibleRoles,
        } as unknown as Partial<ShiftTemplate>)
      }
      qc.invalidateQueries({ queryKey: ['templates'] })
      showToast(`Created template for ${selectedDays.length} day${selectedDays.length !== 1 ? 's' : ''}`)
      setShowAdd(false)
      reset()
      setSelectedDays([])
      setSlots([])
      setRoleReqs([])
      setFlexibleRoles(false)
    } catch (e) {
      qc.invalidateQueries({ queryKey: ['templates'] })
      setCreateError(getApiError(e, 'Some templates failed to create'))
    }
    setSubmitting(false)
  }

  // -- Edit --
  const openEdit = (tmpl: ShiftTemplate) => {
    setEditError(null)
    setEditingTemplate(tmpl)
    resetEdit({
      name: tmpl.name,
      day_of_week: tmpl.day_of_week,
      start_time: tmpl.start_time?.slice(0, 5) ?? '',
      end_time: tmpl.end_time?.slice(0, 5) ?? '',
      location: tmpl.location ?? '',
    })
    setEditFlexibleRoles(tmpl.flexible_roles ?? false)
    if (tmpl.slots && tmpl.slots.length > 0) {
      setEditSlots(tmpl.slots.map((s) => ({ worker_type_id: s.worker_type_id, count: s.required_count })))
    } else {
      setEditSlots(tmpl.worker_type_id ? [{ worker_type_id: tmpl.worker_type_id, count: tmpl.required_count ?? 1 }] : [])
    }
    setEditRoleReqs(tmpl.role_requirements?.map((r) => ({ custom_role_id: r.custom_role_id, required_count: r.required_count, name: r.custom_role_name ?? undefined, color: r.custom_role_color ?? undefined })) ?? [])
  }

  const onEditSubmit = (d: EditForm) => {
    if (!editingTemplate) return
    if (editSlots.length === 0) { showErrorToast('Add at least one worker type'); return }
    if (editProblems.length) return
    setEditError(null)
    updateMut.mutate({
      id: editingTemplate.id,
      payload: {
        name: d.name,
        day_of_week: d.day_of_week,
        start_time: d.start_time,
        end_time: d.end_time,
        location: d.location || undefined,
        slots: editSlots.map((s) => ({ worker_type_id: s.worker_type_id, required_count: s.count })),
        role_requirements: editRoleReqs.filter((r) => r.required_count > 0),
        flexible_roles: editFlexibleRoles,
      },
    })
  }

  // -- Duplicate --
  const duplicateTemplate = async (tmpl: ShiftTemplate, targetDay: number) => {
    const clash = newProblems(templates, targetDay, tmpl)[0]
    if (clash) { setCopyError(`Couldn't copy ${tmpl.name} to ${DAY_NAMES[targetDay]}. ${clash}`); return }
    setCopyError(null)
    try {
      await shiftsApi.createTemplate({
        name: tmpl.name,
        day_of_week: targetDay,
        start_time: tmpl.start_time,
        end_time: tmpl.end_time,
        location: tmpl.location ?? undefined,
        slots: (tmpl.slots?.length ? tmpl.slots : []).map((s) => ({
          worker_type_id: s.worker_type_id,
          required_count: s.required_count,
        })),
      } as unknown as Partial<ShiftTemplate>)
      qc.invalidateQueries({ queryKey: ['templates'] })
      showToast('Template copied')
    } catch (e) { setCopyError(getApiError(e, 'Copy failed')) }
  }

  const openAdd = () => {
    setCreateError(null)
    setStartTouched(false)
    reset({ name: '', start_time: '09:00', end_time: '17:00', location: '' })
    setSelectedDays([])
    setSlots(workerTypes.length > 0 ? [{ worker_type_id: workerTypes[0].id, count: 1 }] : [])
    setRoleReqs([])
    setFlexibleRoles(false)
    setShowAdd(true)
  }

  // Prefill the start with the end of the first selected day's last template (templates run back to back).
  const firstDay = selectedDays.length ? Math.min(...selectedDays) : undefined
  useEffect(() => {
    if (!showAdd || startTouched || firstDay === undefined) return
    setValue('start_time', suggestedStart(templates, firstDay))
  }, [showAdd, startTouched, firstDay, templates, setValue])

  // Live checks with validateDayTemplates(), as the owner types.
  const [cName, cStart, cEnd] = watch(['name', 'start_time', 'end_time'])
  const createProblems = [...selectedDays].sort().flatMap((day) =>
    newProblems(templates, day, { name: cName ?? '', start_time: cStart ?? '', end_time: cEnd ?? '' })
      .map((m) => (selectedDays.length > 1 ? `${DAY_NAMES[day]}: ${m}` : m)))
  const [eName, eDay, eStart, eEnd] = watchEdit(['name', 'day_of_week', 'start_time', 'end_time'])
  const editProblems = editingTemplate
    ? newProblems(templates, Number(eDay ?? editingTemplate.day_of_week), { name: eName ?? '', start_time: eStart ?? '', end_time: eEnd ?? '' }, editingTemplate.id)
    : []

  if (isLoading) return <PageLoader />

  const byDay: Record<number, ShiftTemplate[]> = {}
  templates.forEach((t) => { byDay[t.day_of_week] = [...(byDay[t.day_of_week] ?? []), t] })
  Object.values(byDay).forEach((list) => list.sort((a, b) => a.start_time.localeCompare(b.start_time)))
  // Templates saved before overlaps were blocked: flag them until they're fixed (nothing is changed for them).
  const saved = savedProblems(templates)
  const gaps = coverageGaps(templates, settings?.store_hours)
  // Templates on a day the store is marked closed would schedule people when nobody's open.
  const onClosedDay = (t: ShiftTemplate) => !!settings?.store_hours?.[String(t.day_of_week)]?.closed
  const closedDayCount = templates.filter(onClosedDay).length
  const closedDays = [...new Set(templates.filter(onClosedDay).map((t) => t.day_of_week))].sort().map((d) => DAY_NAMES[d])
  const gapsByDay: Record<number, string[]> = {}
  gaps.forEach((g) => { gapsByDay[g.day] = [...(gapsByDay[g.day] ?? []), `${g.start}–${g.end}`] })

  // Slot picker UI shared between create and edit
  const renderSlotPicker = (
    currentSlots: Slot[],
    onUpdate: (idx: number, field: keyof Slot, value: string | number) => void,
    onRemove: (idx: number) => void,
    onAdd: () => void,
  ) => (
    <div>
      <label className="label">Staff needed</label>
      <div className="space-y-2">
        {currentSlots.map((slot, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              value={slot.count}
              onChange={(e) => onUpdate(idx, 'count', Math.max(1, Number(e.target.value)))}
              className="input w-16 text-center"
            />
            <span className="text-sm text-slate-500">×</span>
            <select
              value={slot.worker_type_id}
              onChange={(e) => onUpdate(idx, 'worker_type_id', e.target.value)}
              className="input flex-1"
            >
              {workerTypes.map((wt: WorkerType) => (
                <option key={wt.id} value={wt.id}>{wt.name}</option>
              ))}
            </select>
            {currentSlots.length > 1 && (
              <button type="button" onClick={() => onRemove(idx)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                <X size={14} />
              </button>
            )}
          </div>
        ))}
        <button type="button" onClick={onAdd} className="text-xs text-brand-600 hover:text-brand-700 font-medium">
          + Add another worker type
        </button>
      </div>
    </div>
  )

  // Role requirement picker
  const renderRoleReqPicker = (
    currentReqs: RoleReq[],
    setReqs: React.Dispatch<React.SetStateAction<RoleReq[]>>,
  ) => {
    if (customRoles.length === 0) return null
    const usedIds = new Set(currentReqs.map((r) => r.custom_role_id))
    const availableRoles = customRoles.filter((cr: CustomRole) => !usedIds.has(cr.id))
    return (
      <div>
        <label className="label flex items-center gap-1.5"><Shield size={13} className="text-slate-400" /> Privilege requirements (optional)</label>
        <div className="space-y-2">
          {currentReqs.map((req, idx) => {
            const roleName = req.name ?? customRoles.find((cr: CustomRole) => cr.id === req.custom_role_id)?.name ?? req.custom_role_id
            const roleColor = req.color ?? customRoles.find((cr: CustomRole) => cr.id === req.custom_role_id)?.color ?? '#6366f1'
            return (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={req.required_count}
                  onChange={(e) => setReqs((prev) => prev.map((r, i) => i === idx ? { ...r, required_count: Math.max(1, Number(e.target.value)) } : r))}
                  className="input w-16 text-center"
                />
                <span className="text-sm text-slate-500">×</span>
                <div className="flex items-center gap-1.5 flex-1 px-3 py-2 border border-slate-200 rounded-lg bg-white">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: roleColor }} />
                  <span className="text-sm text-slate-700">{roleName}</span>
                </div>
                <button type="button" onClick={() => setReqs((prev) => prev.filter((_, i) => i !== idx))} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                  <X size={14} />
                </button>
              </div>
            )
          })}
          {availableRoles.length > 0 && (
            <select
              value=""
              onChange={(e) => {
                if (!e.target.value) return
                const picked = customRoles.find((cr: CustomRole) => cr.id === e.target.value)
                setReqs((prev) => [...prev, { custom_role_id: e.target.value, required_count: 1, name: picked?.name, color: picked?.color }])
                e.target.value = ''
              }}
              className="text-xs border border-dashed border-slate-300 rounded-lg px-2 py-1.5 text-slate-500 bg-white cursor-pointer hover:border-brand-400 w-full"
            >
              <option value="">+ Require a privilege level…</option>
              {availableRoles.map((cr: CustomRole) => (
                <option key={cr.id} value={cr.id}>{cr.name}</option>
              ))}
            </select>
          )}
        </div>
      </div>
    )
  }

  // Display slots summary for a template
  const slotSummary = (t: ShiftTemplate) => {
    if (t.slots && t.slots.length > 0) {
      return t.slots.map((s) => `${s.required_count}× ${s.worker_type_name}`).join(', ')
    }
    return `${t.required_count ?? 1}× ${t.worker_type_name ?? 'Unknown'}`
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">Define recurring shift patterns. Use "Generate from templates" in the AI Scheduler to instantly create a week's worth of shifts.</p>
        </div>
        <button onClick={openAdd} className="btn-primary">
          <Plus size={16} /> New Template
        </button>
      </div>

      <StoreHoursCard hours={settings?.store_hours} />

      {copyError && <Callout tone="danger" title="Template not copied">{copyError}</Callout>}

      {Object.entries(saved.byDay).map(([day, problems]) => {
        const count = (byDay[Number(day)] ?? []).filter((t) => saved.involved.has(t.id)).length
        return (
          <Callout key={day} tone="warning" title={`${count} templates overlap on ${DAY_NAMES[Number(day)]} — fix them so your schedule reads clearly`}>
            {problems.map((m) => <p key={m} className="m-0">{m.replace(`${OVERLAP_PREFIX} `, '')}</p>)}
          </Callout>
        )
      })}

      {closedDayCount > 0 && (
        <Callout tone="warning" title={`${closedDayCount} template${closedDayCount !== 1 ? 's are' : ' is'} on a day the store is closed`}>
          {closedDays.join(', ')} {closedDays.length !== 1 ? 'are' : 'is'} marked closed in store hours but still
          {closedDays.length !== 1 ? ' have' : ' has'} shift templates. Delete those templates, or update the store hours if you're open.
        </Callout>
      )}

      {gaps.length > 0 && (
        <Callout tone="warning" title={`${gaps.length} stretch${gaps.length !== 1 ? 'es' : ''} of open hours ${gaps.length !== 1 ? 'have' : 'has'} no shift`}>
          <p>Nobody is scheduled for these times while the store is open. Add or extend a template to cover them:</p>
          <ul className="mt-1 list-disc pl-5">
            {Object.entries(gapsByDay).map(([day, ranges]) => (
              <li key={day}><span className="font-medium text-ink">{DAY_NAMES[Number(day)]}</span>: {ranges.join(', ')}</li>
            ))}
          </ul>
        </Callout>
      )}

      {templates.length === 0 && (
        <div className="card p-10 text-center">
          <FileText size={32} className="text-slate-300 mx-auto mb-2" />
          <p className="text-slate-500 text-sm">No templates yet. Create your first recurring shift pattern.</p>
        </div>
      )}

      {DAY_NAMES.map((day, idx) => {
        const dayTemplates = byDay[idx] ?? []
        const dayHours = settings?.store_hours?.[String(idx)]
        if (dayTemplates.length === 0 && !gapsByDay[idx]) return null
        return (
          <div key={idx} className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-700">
                {day}
                {dayHours && (
                  <span className="ml-2 font-normal text-ink-muted">
                    {dayHours.closed ? 'Closed' : `Open ${dayHours.open}–${dayHours.close}`}
                  </span>
                )}
              </h3>
              {gapsByDay[idx] && (
                <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-warning">
                  <AlertTriangle size={12} aria-hidden /> No shift for {gapsByDay[idx].join(', ')}
                </p>
              )}
              <DayTimeline templates={dayTemplates} hours={dayHours} overlapping={saved.involved} />
            </div>
            <div className="divide-y divide-slate-100">
              {dayTemplates.map((t) => (
                <div key={t.id} className="flex items-center gap-4 px-4 py-3">
                  <div className="flex gap-0.5 shrink-0">
                    {(t.slots?.length ? t.slots : [{ worker_type_color: t.worker_type_color }]).map((s, i) => (
                      <div
                        key={i}
                        className="w-2 h-10 rounded-full"
                        style={{ backgroundColor: s.worker_type_color ?? '#6366f1' }}
                      />
                    ))}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{t.name}</p>
                    {onClosedDay(t) && (
                      <p className="flex items-center gap-1 text-xs font-medium text-warning">
                        <AlertTriangle size={12} aria-hidden /> The store is closed on {DAY_NAMES[t.day_of_week]}, so this shift won't be needed.
                      </p>
                    )}
                    {saved.involved.has(t.id) && (
                      <p className="flex items-center gap-1 text-xs font-medium text-warning">
                        <AlertTriangle size={12} aria-hidden /> Overlaps another template on {DAY_NAMES[t.day_of_week]}. Change its times so they run back to back.
                      </p>
                    )}
                    <p className="text-xs text-slate-500">
                      {t.start_time.slice(0, 5)} – {t.end_time.slice(0, 5)} • {slotSummary(t)}
                      {t.location && ` • ${t.location}`}
                      {(t.role_requirements?.length ?? 0) > 0 && ` • ${t.role_requirements.map((r) => `${r.required_count}× ${r.custom_role_name ?? r.custom_role_id}`).join(', ')}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => openEdit(t)} className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg" title="Edit">
                      <Pencil size={14} />
                    </button>
                    <select
                      defaultValue=""
                      onChange={(e) => { if (e.target.value) { duplicateTemplate(t, Number(e.target.value)); e.target.value = '' } }}
                      className="text-xs border border-slate-200 rounded-lg px-1.5 py-1 text-slate-500 bg-white cursor-pointer hover:border-slate-300"
                    >
                      <option value="" disabled>Copy to…</option>
                      {DAY_NAMES.map((d, i) => i !== idx && <option key={i} value={i}>{d}</option>)}
                    </select>
                    <button onClick={() => deleteMut.mutate(t.id)} className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}

      {/* Create Modal */}
      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="New Shift Template">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
          <div>
            <label className="label">Template name</label>
            <input {...register('name', { required: true })} className="input" placeholder="e.g. Morning Shift" />
          </div>
          <div>
            <label className="label">Days</label>
            <div className="flex gap-1.5">
              {DAY_NAMES.map((d, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedDays((prev) => prev.includes(i) ? prev.filter((x) => x !== i) : [...prev, i])}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    selectedDays.includes(i)
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-brand-300'
                  }`}
                >
                  {d.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Start</label>
              <select {...register('start_time', { required: true, onChange: () => setStartTouched(true) })} className="input">
                {TIME_OPTIONS.map(t => (
                  <option key={t} value={t}>{formatTimeOption(t)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">End</label>
              <select {...register('end_time', { required: true })} className="input">
                {TIME_OPTIONS.map(t => (
                  <option key={t} value={t}>{formatTimeOption(t)}</option>
                ))}
              </select>
            </div>
          </div>
          {renderSlotPicker(slots, updateSlot, removeSlot, addSlot)}
          {renderRoleReqPicker(roleReqs, setRoleReqs)}
          <div>
            <label className="label">Location (optional)</label>
            <input {...register('location')} className="input" placeholder="e.g. Main floor" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={flexibleRoles}
              onChange={(e) => setFlexibleRoles(e.target.checked)}
              className="accent-brand-600"
            />
            <span className="text-sm text-slate-700">Flexible roles — let one employee cover multiple roles during this shift (e.g. Cook + Cashier)</span>
          </label>
          {createProblems.length > 0 && (
            <Callout tone="danger" title={createProblems.some((m) => m.includes(OVERLAP_PREFIX)) ? "Overlapping shifts aren't allowed" : 'Check the times'}>
              {createProblems.map((m) => <p key={m} className="m-0">{m.replace(`${OVERLAP_PREFIX} `, '')}</p>)}
            </Callout>
          )}
          {createError && <Callout tone="danger" title="Template not created">{createError}</Callout>}
          <div className="flex gap-2 pt-2">
            <button type="submit" disabled={selectedDays.length === 0 || slots.length === 0 || submitting || createProblems.length > 0} className="btn-primary flex-1 justify-center">
              {submitting ? 'Creating…' : selectedDays.length > 0 && slots.length > 0
                ? `Create for ${selectedDays.length} day${selectedDays.length !== 1 ? 's' : ''}`
                : 'Pick days & staff above'}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>

      {/* Edit Modal */}
      <Modal open={!!editingTemplate} onClose={() => setEditingTemplate(null)} title="Edit Shift Template">
        <form onSubmit={handleEditSubmit(onEditSubmit)} className="space-y-3">
          <div>
            <label className="label">Template name</label>
            <input {...registerEdit('name', { required: true })} className="input" />
          </div>
          <div>
            <label className="label">Day of week</label>
            <select {...registerEdit('day_of_week', { valueAsNumber: true })} className="input">
              {DAY_NAMES.map((d, i) => (
                <option key={i} value={i}>{d}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Start</label>
              <select {...registerEdit('start_time', { required: true })} className="input">
                {TIME_OPTIONS.map(t => (
                  <option key={t} value={t}>{formatTimeOption(t)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">End</label>
              <select {...registerEdit('end_time', { required: true })} className="input">
                {TIME_OPTIONS.map(t => (
                  <option key={t} value={t}>{formatTimeOption(t)}</option>
                ))}
              </select>
            </div>
          </div>
          {renderSlotPicker(editSlots, updateEditSlot, removeEditSlot, addEditSlot)}
          {renderRoleReqPicker(editRoleReqs, setEditRoleReqs)}
          <div>
            <label className="label">Location (optional)</label>
            <input {...registerEdit('location')} className="input" placeholder="e.g. Main floor" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={editFlexibleRoles}
              onChange={(e) => setEditFlexibleRoles(e.target.checked)}
              className="accent-brand-600"
            />
            <span className="text-sm text-slate-700">Flexible roles — let one employee cover multiple roles during this shift (e.g. Cook + Cashier)</span>
          </label>
          {editProblems.length > 0 && (
            <Callout tone="danger" title={editProblems.some((m) => m.includes(OVERLAP_PREFIX)) ? "Overlapping shifts aren't allowed" : 'Check the times'}>
              {editProblems.map((m) => <p key={m} className="m-0">{m.replace(`${OVERLAP_PREFIX} `, '')}</p>)}
            </Callout>
          )}
          {editError && <Callout tone="danger" title="Changes not saved">{editError}</Callout>}
          <div className="flex gap-2 pt-2">
            <button type="submit" disabled={updateMut.isPending || editSlots.length === 0 || editProblems.length > 0} className="btn-primary flex-1 justify-center">
              {updateMut.isPending ? 'Saving…' : 'Save Changes'}
            </button>
            <button type="button" onClick={() => setEditingTemplate(null)} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
