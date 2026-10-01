import { Check } from 'lucide-react'
import { Button } from '../components/Button'
import { DecisionItem } from '../components/Decision'
import { TabBar } from '../components/Navigation'
import { Avatar } from '../components/Person'
import { managerTabs } from './nav'

/**
 * Manager approvals on the phone: the same decisions as the desktop "Today" page as cards with big
 * buttons; what was handled automatically below. The parent must give it a height.
 */
export function ManagerApprovals() {
  return (
    <div className="flex h-full flex-col overflow-hidden bg-canvas text-ink">
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5 pt-6">
        <header className="flex items-center gap-3">
          <div className="flex-1">
            <h1 className="m-0 text-[26px] font-650 leading-8 tracking-[-0.02em]">Approvals</h1>
            <p className="m-0 mt-0.5 text-small text-ink-subtle">3 need you · 4 handled automatically today</p>
          </div>
          <Avatar name="Maya Reyes" size="lg" />
        </header>

        <DecisionItem variant="card" kind="Time off" meta="2 h ago" title="Priya Shah · Sat, Oct 10"
          actions={<><Button variant="secondary">Decline</Button><Button>Approve + Dev</Button></>}>
          Dev Rao can take her Grill shift, 10 AM – 6 PM. No overtime, all rules pass.
        </DecisionItem>
        <DecisionItem variant="card" kind="Open shift" kindTone="warning" meta="Sat" title="Grill · Sat 5 – 11 PM"
          actions={<><Button variant="secondary">Post to team</Button><Button>Offer to Marcus</Button></>}>
          No Grill staff are free. Marcus is cross-trained and free after 5 PM.
        </DecisionItem>
        <DecisionItem variant="card" kind="Swap" meta="Starts tomorrow" title="Ana Kim → Jordan Lee · Thu"
          actions={<><Button variant="secondary">Decline</Button><Button>Approve</Button></>}>
          Cashier 11 AM – 7 PM. All rules pass. It's here only because it starts in under 24 h.
        </DecisionItem>

        <section className="mt-1 flex flex-col gap-2">
          <h2 className="m-0 text-small font-semibold uppercase tracking-[0.06em] text-ink-subtle">Handled for you</h2>
          <div className="divide-y divide-border rounded-lg border border-border bg-surface shadow-sm">
            {[
              ['Jordan called out. Ana took his shift.', '7:02'],
              ['Swap approved: Dev and Sarah, Mon Grill.', 'Tue'],
            ].map(([t, w]) => (
              <div key={t} className="flex gap-3 px-4 py-3">
                <Check size={18} className="mt-px shrink-0 text-success" aria-hidden />
                <span className="flex-1">{t}</span>
                <span className="text-caption font-normal text-ink-subtle">{w}</span>
              </div>
            ))}
          </div>
          <a href="/manager/activity" className="px-0.5 py-2 text-body font-medium text-primary hover:text-primary-hover">See all activity</a>
        </section>
      </div>
      <TabBar items={managerTabs('approvals')} />
    </div>
  )
}
