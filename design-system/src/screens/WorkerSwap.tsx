import { useState, type ReactNode } from 'react'
import { ChevronLeft, Send, ShieldCheck, Users } from 'lucide-react'
import { Button } from '../components/Button'
import { Callout } from '../components/Callout'
import { TextField } from '../components/Field'
import { Avatar, RoleDot } from '../components/Person'
import { SegmentedControl } from '../components/SegmentedControl'
import { cn } from '../lib/cn'

type Mode = 'swap' | 'give' | 'callout'
/** swapApi.whoCanCover(shift_id) — extended with a reason line per person. */
const candidates = [
  { id: 'dev', name: 'Dev Rao', meta: 'Free · 24 h with this shift' },
  { id: 'marcus', name: 'Marcus Patel', meta: 'Cross-trained on Grill · 17 h with this shift' },
]

/**
 * Give away / swap / call out a shift (/worker/swaps). Shows only people who can legally take it,
 * explains who can't, and says up front whether a manager has to approve.
 * The parent must give it a height.
 */
export function WorkerSwap() {
  const [mode, setMode] = useState<Mode>('give')
  const [who, setWho] = useState('dev')
  const first = who === 'anyone' ? 'everyone eligible' : candidates.find((c) => c.id === who)!.name.split(' ')[0]
  const option = (id: string, name: string, meta: string, avatar: ReactNode) => (
    <label key={id} className={cn('flex min-h-[60px] cursor-pointer items-center gap-3 px-4 py-3', who === id && 'bg-primary-soft')}>
      <input type="radio" name="who" checked={who === id} onChange={() => setWho(id)} className="h-5 w-5 shrink-0 accent-[var(--primary)]" />
      {avatar}
      <span className="flex-1">
        <span className="block font-medium">{name}</span>
        <span className="text-small text-ink-muted">{meta}</span>
      </span>
    </label>
  )
  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas text-ink">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border bg-surface px-2">
        <a href="/worker/dashboard" aria-label="Back" className="grid h-11 w-11 place-items-center rounded-md text-ink-muted hover:bg-surface-subtle"><ChevronLeft size={20} aria-hidden /></a>
        <h1 className="m-0 text-[17px] font-semibold leading-6">Change a shift</h1>
      </header>

      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-center gap-3.5 rounded-lg border border-border bg-surface p-4 shadow-sm">
          <span className="flex h-12 w-11 flex-col items-center justify-center rounded-[10px] bg-surface-subtle text-[11px] leading-[14px] text-ink-subtle">
            Fri<b className="text-[18px] leading-[22px] tabular text-ink">9</b>
          </span>
          <div>
            <p className="m-0 font-semibold tabular">2:00 – 8:00 PM</p>
            <p className="m-0 mt-0.5 flex items-center gap-1.5 text-small text-ink-muted"><RoleDot color="amber" /> Grill · Mid · Main St · 6 h</p>
          </div>
        </div>

        <SegmentedControl<Mode>
          block size="md" label="What do you want to do" value={mode} onChange={setMode}
          options={[{ value: 'swap', label: 'Swap it' }, { value: 'give', label: 'Give it away' }, { value: 'callout', label: 'Call out' }]}
        />

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 flex w-full items-baseline">
            <span className="flex-1 text-[15px] font-semibold leading-[22px]">Who can take it</span>
            <span className="text-caption font-normal text-ink-subtle">Checked against every rule</span>
          </legend>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
            {candidates.map((c) => option(c.id, c.name, c.meta, <Avatar name={c.name} />))}
            {option('anyone', 'Anyone who can', 'First of Dev and Marcus to accept',
              <span className="grid h-7 w-7 place-items-center rounded-full bg-primary-soft text-primary-soft-ink"><Users size={14} aria-hidden /></span>)}
          </div>
          <p className="m-0 mt-1 px-0.5 text-small text-ink-subtle">
            Can't take it: Priya, who isn't available Friday afternoons, and Ana, who already works the Friday opening (13 h daily limit).
          </p>
        </fieldset>

        <TextField label={`Note for ${who === 'anyone' ? 'them' : first}`} optional placeholder="e.g. Family thing, thank you!" />

        <Callout tone="success" icon={ShieldCheck} title="No manager approval needed">
          When {first} accepts, the shift is theirs. You both get a confirmation, and Maya gets an FYI.
        </Callout>
      </div>

      <div className="shrink-0 border-t border-border bg-surface px-5 pb-5 pt-3">
        <Button size="lg" block icon={Send}>{who === 'anyone' ? 'Offer to everyone eligible' : `Ask ${first} to take it`}</Button>
      </div>
    </div>
  )
}
