import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Plus, Pencil, Trash2, CalendarHeart, RefreshCw, Globe, Download, Check } from 'lucide-react'
import { holidaysApi } from '../../api/holidays'
import type { Holiday, CountryInfo, CountryHolidayPreview } from '../../api/holidays'
import Modal from '../../components/common/Modal'
import toast from 'react-hot-toast'

export default function Holidays() {
  const qc = useQueryClient()
  const currentYear = new Date().getFullYear()
  const [year, setYear] = useState(currentYear)
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Holiday | null>(null)
  const [showImport, setShowImport] = useState(false)

  // Form state
  const [formName, setFormName] = useState('')
  const [formDate, setFormDate] = useState('')
  const [formRecurring, setFormRecurring] = useState(false)
  const [formNotes, setFormNotes] = useState('')

  const { data: holidays = [], isLoading } = useQuery({
    queryKey: ['holidays', year],
    queryFn: () => holidaysApi.list(year),
  })

  const createMut = useMutation({
    mutationFn: (payload: Partial<Holiday>) => holidaysApi.create(payload),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['holidays'] }); toast.success('Holiday added'); closeForm() },
    onError: () => toast.error('Failed to add holiday'),
  })

  const updateMut = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<Holiday> }) => holidaysApi.update(id, payload),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['holidays'] }); toast.success('Holiday updated'); closeForm() },
    onError: () => toast.error('Failed to update holiday'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => holidaysApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['holidays'] }); toast.success('Holiday removed') },
  })

  const openAdd = () => {
    setEditing(null)
    setFormName('')
    setFormDate('')
    setFormRecurring(false)
    setFormNotes('')
    setShowForm(true)
  }

  const openEdit = (h: Holiday) => {
    setEditing(h)
    setFormName(h.name)
    setFormDate(h.date)
    setFormRecurring(h.recurring)
    setFormNotes(h.notes ?? '')
    setShowForm(true)
  }

  const closeForm = () => { setShowForm(false); setEditing(null) }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const payload = { name: formName, date: formDate, recurring: formRecurring, notes: formNotes || null }
    if (editing) {
      updateMut.mutate({ id: editing.id, payload })
    } else {
      createMut.mutate(payload)
    }
  }

  const isPending = createMut.isPending || updateMut.isPending

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <select
            className="input w-auto text-sm"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[currentYear - 1, currentYear, currentYear + 1, currentYear + 2].map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <span className="text-sm text-slate-500">{holidays.length} holiday{holidays.length !== 1 ? 's' : ''}</span>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowImport(true)} className="btn-secondary flex items-center gap-1.5">
            <Globe size={16} /> Import by Country
          </button>
          <button onClick={openAdd} className="btn-primary flex items-center gap-1.5">
            <Plus size={16} /> Add Holiday
          </button>
        </div>
      </div>

      {/* Holiday list */}
      {isLoading ? (
        <div className="text-center py-12 text-slate-400">Loading…</div>
      ) : holidays.length === 0 ? (
        <div className="card p-12 text-center">
          <CalendarHeart size={40} className="mx-auto text-slate-300 mb-3" />
          <p className="text-slate-500">No holidays set for {year}.</p>
          <p className="text-sm text-slate-400 mt-1">Add holidays so you get notified when building schedules.</p>
        </div>
      ) : (
        <div className="card divide-y divide-slate-100 overflow-hidden">
          {holidays.map((h) => (
            <div key={h.id} className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors">
              <div className="flex items-center justify-center w-12 h-12 rounded-lg bg-amber-50 text-amber-600 shrink-0">
                <span className="text-lg font-bold">{format(new Date(h.date + 'T00:00:00'), 'd')}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-800 truncate">{h.name}</p>
                  {h.recurring && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                      <RefreshCw size={9} /> Yearly
                    </span>
                  )}
                  {h.is_closed && (
                    <span className="text-[10px] font-medium text-red-600 bg-red-50 px-1.5 py-0.5 rounded">Closed</span>
                  )}
                  {h.custom_open_time && !h.is_closed && (
                    <span className="text-[10px] font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                      {h.custom_open_time} – {h.custom_close_time}
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-500">
                  {format(new Date(h.date + 'T00:00:00'), 'EEEE, MMMM d, yyyy')}
                </p>
                {h.notes && <p className="text-xs text-slate-400 mt-0.5">{h.notes}</p>}
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => openEdit(h)} className="p-2 text-slate-400 hover:text-brand-600 rounded">
                  <Pencil size={15} />
                </button>
                <button onClick={() => deleteMut.mutate(h.id)} className="p-2 text-slate-400 hover:text-red-500 rounded">
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit modal */}
      <Modal isOpen={showForm} onClose={closeForm} title={editing ? 'Edit Holiday' : 'Add Holiday'}>
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="label">Name</label>
            <input
              className="input"
              placeholder="e.g. Christmas Day"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              className="input"
              value={formDate}
              onChange={(e) => setFormDate(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="recurring"
              checked={formRecurring}
              onChange={(e) => setFormRecurring(e.target.checked)}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            <label htmlFor="recurring" className="text-sm text-slate-700">
              Repeats every year
            </label>
          </div>
          <div>
            <label className="label">Notes <span className="text-slate-400 font-normal">(optional)</span></label>
            <textarea
              className="input h-20 resize-none"
              placeholder="Any additional notes…"
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" disabled={isPending} className="btn-primary flex-1 justify-center">
              {isPending ? 'Saving…' : editing ? 'Update' : 'Add Holiday'}
            </button>
            <button type="button" onClick={closeForm} className="btn-secondary">Cancel</button>
          </div>
        </form>
      </Modal>

      {/* Country import modal */}
      <CountryImportModal
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        year={year}
        onImported={() => {
          qc.invalidateQueries({ queryKey: ['holidays'] })
          setShowImport(false)
        }}
      />
    </div>
  )
}

// ── Country import modal ─────────────────────────────────────────────────────

function CountryImportModal({
  isOpen,
  onClose,
  year,
  onImported,
}: {
  isOpen: boolean
  onClose: () => void
  year: number
  onImported: () => void
}) {
  const [selectedCountry, setSelectedCountry] = useState('')
  const [preview, setPreview] = useState<CountryHolidayPreview[]>([])
  const [loadingPreview, setLoadingPreview] = useState(false)

  const { data: countries = [] } = useQuery({
    queryKey: ['holiday-countries'],
    queryFn: holidaysApi.countries,
    enabled: isOpen,
  })

  const importMut = useMutation({
    mutationFn: () => holidaysApi.importCountry(selectedCountry, year),
    onSuccess: (data) => {
      toast.success(`Imported ${data.length} holiday${data.length !== 1 ? 's' : ''}`)
      onImported()
      setSelectedCountry('')
      setPreview([])
    },
    onError: () => toast.error('Import failed'),
  })

  const handleCountryChange = async (code: string) => {
    setSelectedCountry(code)
    if (!code) { setPreview([]); return }
    setLoadingPreview(true)
    try {
      const data = await holidaysApi.previewCountry(code, year)
      setPreview(data)
    } catch {
      setPreview([])
    } finally {
      setLoadingPreview(false)
    }
  }

  const handleClose = () => {
    onClose()
    setSelectedCountry('')
    setPreview([])
  }

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Import Holidays by Country">
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          Select a country to auto-add its public holidays for {year}. Duplicates will be skipped.
        </p>

        <div>
          <label className="label">Country</label>
          <select
            className="input"
            value={selectedCountry}
            onChange={(e) => handleCountryChange(e.target.value)}
          >
            <option value="">Select a country…</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.count} holidays)
              </option>
            ))}
          </select>
        </div>

        {/* Preview */}
        {loadingPreview && (
          <div className="text-center py-4 text-sm text-slate-400">Loading preview…</div>
        )}
        {preview.length > 0 && (
          <div className="border border-slate-200 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
            <div className="divide-y divide-slate-100">
              {preview.map((h, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="flex items-center justify-center w-8 h-8 rounded bg-amber-50 text-amber-600 text-sm font-bold shrink-0">
                    {new Date(h.date + 'T00:00:00').getDate()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{h.name}</p>
                    <p className="text-xs text-slate-500">
                      {format(new Date(h.date + 'T00:00:00'), 'EEEE, MMMM d')}
                    </p>
                  </div>
                  {h.recurring && (
                    <span className="text-[10px] font-medium text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                      <RefreshCw size={8} /> Yearly
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-1">
          <button
            onClick={() => importMut.mutate()}
            disabled={!selectedCountry || importMut.isPending}
            className="btn-primary flex-1 justify-center flex items-center gap-1.5"
          >
            <Download size={16} />
            {importMut.isPending ? 'Importing…' : `Import ${preview.length} Holidays`}
          </button>
          <button type="button" onClick={handleClose} className="btn-secondary">
            Cancel
          </button>
        </div>
      </div>
    </Modal>
  )
}
